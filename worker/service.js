/* Regras de negócio: contas, KEYs, ativação, renovação, revogação, expiração e histórico.
   TODA validação acontece aqui, no servidor. O aplicativo só pergunta e exibe. */
import * as S from './security.js';
const DAY = 86400000;
const bytes = s => new TextEncoder().encode(String(s)).length;

function create(db, vault, opts) {
  opts = opts || {};
  const clock = opts.now || (() => Date.now());
  const MAX_DATA = opts.maxDataBytes || 2 * 1024 * 1024;

  async function ev(keyId, accountId, type, days, detail, actor) {
    await db.run('INSERT INTO key_events (key_id, account_id, type, days, detail, ts, actor) VALUES (?,?,?,?,?,?,?)', keyId || null, accountId || null, type, days == null ? null : days, detail || null, clock(), actor || 'system');
  }
  async function alog(action, target, detail, ip) { await db.run('INSERT INTO admin_log (ts, action, target, detail, ip) VALUES (?,?,?,?,?)', clock(), action, target || null, detail || null, ip || null); }

  /* expiração automática: tudo que passou da data vira 'expired' e gera um evento. Roda em cada consulta e a cada minuto. */
  async function sweep() {
    const now = clock();
    const rows = await db.all("SELECT id, account_id, expires_at FROM keys WHERE status='active' AND kind='temp' AND expires_at IS NOT NULL AND expires_at <= ?", now);
    for (const k of rows) { await db.run("UPDATE keys SET status='expired' WHERE id=? AND status='active'", k.id); await ev(k.id, k.account_id, 'expired', null, null, 'system'); }
    return rows.length;
  }

  /* ---------------------------------------------------------------- contas */
  async function register(info) {
    const id = S.newAccountId(), secret = S.token(32), recovery = S.newRecoveryCode();
    await db.run('INSERT INTO accounts (id, secret_hash, recovery_hash, nickname, created_at, last_seen, device, app_ver) VALUES (?,?,?,?,?,?,?,?)',
      id, await S.sha256(secret), await vault.hmac(S.normalizeRecovery(recovery)), clean(info && info.nickname, 40), clock(), clock(), clean(info && info.device, 60), clean(info && info.ver, 20));
    await ev(null, id, 'account_created', null, null, 'app');
    return { accountId: id, secret, recovery };
  }
  function clean(v, n) { v = String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n); return v || null; }
  async function authAccount(header) {
    const m = /^Bearer\s+(JS-[0-9A-Z]{5}-[0-9A-Z]{5})\.([A-Za-z0-9_-]{20,64})$/.exec(String(header || ''));
    if (!m) return null;
    const a = await db.get('SELECT * FROM accounts WHERE id=?', m[1]);
    if (!a || !S.safeEqual(a.secret_hash, await S.sha256(m[2]))) return null;
    return a;
  }
  async function touch(acc, info) { await db.run('UPDATE accounts SET last_seen=?, device=COALESCE(?,device), app_ver=COALESCE(?,app_ver) WHERE id=?', clock(), clean(info && info.device, 60), clean(info && info.ver, 20), acc.id); }
  async function setNickname(acc, nick) { await db.run('UPDATE accounts SET nickname=? WHERE id=?', clean(nick, 40), acc.id); }
  /* recuperação: o código de 24 caracteres (mostrado uma única vez no app) gera um novo segredo para o novo aparelho */
  async function recover(accountId, code) {
    const a = await db.get('SELECT * FROM accounts WHERE id=?', String(accountId || '').toUpperCase());
    const n = S.normalizeRecovery(code);
    if (!a || !n || !a.recovery_hash || !S.safeEqual(a.recovery_hash, await vault.hmac(n))) return null;
    const secret = S.token(32), newRec = S.newRecoveryCode();
    await db.run('UPDATE accounts SET secret_hash=?, recovery_hash=?, last_seen=? WHERE id=?', await S.sha256(secret), await vault.hmac(S.normalizeRecovery(newRec)), clock(), a.id);
    await ev(null, a.id, 'account_recovered', null, null, 'app');
    return { accountId: a.id, secret, recovery: newRec };
  }

  async function rotateRecovery(acc) {
    const rec = S.newRecoveryCode(); await db.run('UPDATE accounts SET recovery_hash=? WHERE id=?', await vault.hmac(S.normalizeRecovery(rec)), acc.id); await ev(null, acc.id, 'recovery_rotated', null, null, 'app'); return rec;
  }

  /* ---------------------------------------------------------------- estado de acesso */
  const publicKey = k => k && ({ id: k.id, hint: k.hint, kind: k.kind, days: k.duration_days, status: k.status, activatedAt: k.activated_at, expiresAt: k.expires_at });
  async function currentKey(accountId) {
    await sweep();
    const act = await db.all("SELECT * FROM keys WHERE account_id=? AND status='active'", accountId);
    if (act.length) { const perm = act.filter(k => k.kind === 'perm')[0]; return perm || act.sort((a, b) => b.expires_at - a.expires_at)[0]; }
    return await db.get("SELECT * FROM keys WHERE account_id=? AND status IN ('expired','revoked') ORDER BY COALESCE(activated_at, created_at) DESC, id DESC LIMIT 1", accountId);
  }
  async function statusOf(accountId) {
    const now = clock(), k = await currentKey(accountId);
    const hist = await db.all("SELECT type, days, detail, ts, actor FROM key_events WHERE account_id=? AND type IN ('activated','renewed','assigned','duration_changed','revoked','unrevoked','expired') ORDER BY ts DESC, id DESC LIMIT 30", accountId);
    const out = { accountId, serverTime: now, status: 'none', permanent: false, plan: null, keyHint: null, activatedAt: null, expiresAt: null, daysLeft: null, history: hist };
    if (!k) return out;
    out.status = k.status === 'active' ? 'active' : k.status; /* active | expired | revoked */
    out.permanent = k.kind === 'perm'; out.plan = k.kind === 'perm' ? 'permanent' : k.duration_days; out.keyHint = k.hint;
    out.activatedAt = k.activated_at; out.expiresAt = k.kind === 'perm' ? null : k.expires_at;
    if (out.status === 'active' && k.kind === 'temp') out.daysLeft = Math.max(0, Math.ceil((k.expires_at - now) / DAY));
    return out;
  }

  /* ---------------------------------------------------------------- ativação (app) */
  async function reply(code, ok, acc, extra) { return Object.assign({ ok: !!ok, code }, extra || {}, { access: await statusOf(acc.id) }); }
  async function activate(acc, rawCode) {
    await sweep();
    const norm = S.normalizeKey(rawCode);
    if (!norm) return await reply('invalid', false, acc);
    return await db.tx(async () => {
      const k = await db.get('SELECT * FROM keys WHERE code_hash=?', await vault.hmac(norm));
      if (!k) { await ev(null, acc.id, 'activation_failed', null, 'invalid', 'app'); return await reply('invalid', false, acc); }
      if (k.status === 'revoked') { await ev(k.id, acc.id, 'activation_failed', null, 'revoked', 'app'); return await reply('revoked', false, acc); }
      if (k.account_id && k.account_id !== acc.id) { await ev(k.id, acc.id, 'reuse_attempt', null, 'outra conta: ' + k.account_id, 'app'); return await reply('used', false, acc); }
      if (k.account_id === acc.id) {
        if (k.status === 'expired') return await reply('expired', false, acc);
        return await reply('already_active', true, acc);
      }
      /* KEY disponível: reserva atômica (se duas contas tentarem ao mesmo tempo, só uma vence) */
      const claim = await db.run("UPDATE keys SET account_id=? WHERE id=? AND account_id IS NULL AND status='available'", acc.id, k.id);
      if (claim.changes !== 1) { await ev(k.id, acc.id, 'reuse_attempt', null, 'disputa simultânea', 'app'); return await reply('used', false, acc); }
      const now = clock(), cur = await db.get("SELECT * FROM keys WHERE account_id=? AND status='active' ORDER BY (kind='perm') DESC, expires_at DESC LIMIT 1", acc.id);
      if (cur) { /* já tem acesso válido: os dias da nova KEY SOMAM ao vencimento atual */
        if (cur.kind === 'perm') { /* nada a somar; consome a KEY */ }
        else if (k.kind === 'perm') await db.run("UPDATE keys SET kind='perm', duration_days=NULL, expires_at=NULL WHERE id=?", cur.id);
        else await db.run('UPDATE keys SET expires_at=expires_at+?, duration_days=COALESCE(duration_days,0)+? WHERE id=?', k.duration_days * DAY, k.duration_days, cur.id);
        await db.run("UPDATE keys SET status='consumed', account_id=?, activated_at=?, expires_at=NULL WHERE id=?", acc.id, now, k.id);
        await ev(k.id, acc.id, 'activated', k.duration_days, 'somada ao acesso atual (KEY ' + cur.hint + ')', 'app');
        await ev(cur.id, acc.id, 'renewed', k.duration_days, 'por KEY ' + k.hint, 'app');
        return await reply('renewed', true, acc);
      }
      await db.run("UPDATE keys SET status='active', account_id=?, activated_at=?, expires_at=? WHERE id=?", acc.id, now, k.kind === 'perm' ? null : now + k.duration_days * DAY, k.id);
      await ev(k.id, acc.id, 'activated', k.duration_days, null, 'app');
      return await reply('activated', true, acc);
    });
  }

  /* ---------------------------------------------------------------- administração */
  function normDays(v) { if (v === 'perm' || v === 'permanent' || v === null) return null; const n = Math.floor(+v); if (!(n >= 1 && n <= 36500)) throw httpErr(400, 'Duração inválida: use de 1 a 36500 dias ou permanente.'); return n; }
  function httpErr(status, msg) { const e = new Error(msg); e.status = status; return e; }
  async function createKeys(a, ip) {
    const days = normDays(a.days), count = Math.floor(+a.count || 1);
    if (!(count >= 1 && count <= 200)) throw httpErr(400, 'Quantidade: de 1 a 200 por vez.');
    const batch = count > 1 ? S.token(6) : null, note = clean(a.note, 80), out = [];
    await db.tx(async () => {
      for (let i = 0; i < count; i++) {
        let code, norm, tries = 0;
        do { code = S.newKeyCode(); norm = S.normalizeKey(code); tries++; } while (await db.get('SELECT 1 FROM keys WHERE code_hash=?', await vault.hmac(norm)) && tries < 5);
        const r = await db.run("INSERT INTO keys (code_hash, code_enc, hint, kind, duration_days, status, created_at, note, batch) VALUES (?,?,?,?,?,'available',?,?,?)", await vault.hmac(norm), await vault.encrypt(code), code.slice(-4), days == null ? 'perm' : 'temp', days, clock(), note, batch);
        await ev(Number(r.lastInsertRowid), null, 'created', days, note, 'admin'); out.push({ id: Number(r.lastInsertRowid), code, days, kind: days == null ? 'perm' : 'temp' });
      }
      await alog('keys.create', (batch || 'single'), count + ' KEY(s), ' + (days == null ? 'permanente' : days + ' dias'), ip);
    });
    return out;
  }
  async function keyView(k) {
    const now = clock(), acc = k.account_id ? await db.get('SELECT id, nickname FROM accounts WHERE id=?', k.account_id) : null;
    const left = k.status === 'active' && k.kind === 'temp' ? Math.max(0, Math.ceil((k.expires_at - now) / DAY)) : null;
    return { id: k.id, hint: k.hint, kind: k.kind, days: k.duration_days, status: k.status, createdAt: k.created_at, activatedAt: k.activated_at, expiresAt: k.expires_at, daysLeft: left, accountId: k.account_id, accountName: acc ? acc.nickname : null, note: k.note, batch: k.batch };
  }
  async function listKeys(q) {
    await sweep();
    const where = [], p = [];
    if (q.status && q.status !== 'all') { if (q.status === 'permanent') where.push("kind='perm'"); else { where.push('status=?'); p.push(q.status); } }
    if (q.search) { const s = '%' + String(q.search).slice(0, 60).replace(/[%_]/g, '') + '%'; where.push('(hint LIKE ? OR note LIKE ? OR account_id LIKE ? OR batch LIKE ? OR id = ?)'); p.push(s, s, s, s, parseInt(q.search, 10) || -1); }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '', page = Math.max(1, +q.page || 1), size = Math.min(100, Math.max(5, +q.size || 25));
    const total = (await db.get('SELECT COUNT(*) n FROM keys' + w, ...p)).n;
    const rows = await db.all('SELECT * FROM keys' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?', ...p, size, (page - 1) * size);
    return { total, page, size, items: await Promise.all(rows.map(keyView)) };
  }
  async function getKey(id) { const k = await db.get('SELECT * FROM keys WHERE id=?', +id); if (!k) throw httpErr(404, 'KEY não encontrada.'); return k; }
  async function revealKey(id, ip) { const k = await getKey(id); await alog('keys.reveal', '#' + k.id, null, ip); return await vault.decrypt(k.code_enc); }
  async function revoke(id, ip) {
    const k = await getKey(id); if (k.status === 'revoked') throw httpErr(409, 'Esta KEY já está revogada.');
    await db.tx(async () => { await db.run("UPDATE keys SET status='revoked' WHERE id=?", k.id); await ev(k.id, k.account_id, 'revoked', null, null, 'admin'); await alog('keys.revoke', '#' + k.id, 'status anterior: ' + k.status, ip); });
    return await keyView(await getKey(id));
  }
  async function unrevoke(id, ip) {
    const k = await getKey(id); if (k.status !== 'revoked') throw httpErr(409, 'Esta KEY não está revogada.');
    const now = clock(); let st = 'available';
    if (k.account_id) st = k.kind === 'perm' || k.expires_at > now ? 'active' : 'expired';
    await db.tx(async () => { await db.run('UPDATE keys SET status=? WHERE id=?', st, k.id); await ev(k.id, k.account_id, 'unrevoked', null, 'volta como ' + st, 'admin'); await alog('keys.unrevoke', '#' + k.id, st, ip); });
    return await keyView(await getKey(id));
  }
  /* renovar: soma dias ao vencimento atual (se ainda vale) ou a partir de agora (se já venceu) */
  async function renewKey(id, daysIn, ip) {
    const k = await getKey(id), days = normDays(daysIn);
    if (days == null) throw httpErr(400, 'Informe a quantidade de dias a somar.');
    if (k.kind === 'perm') throw httpErr(409, 'KEY permanente não precisa de renovação.');
    if (k.status === 'revoked') throw httpErr(409, 'KEY revogada: reative antes de renovar.');
    if (!k.account_id || !k.activated_at) throw httpErr(409, 'Esta KEY ainda não foi ativada por nenhuma conta; altere a duração dela.');
    const now = clock(), base = Math.max(k.expires_at || 0, now), exp = base + days * DAY;
    await db.tx(async () => { await db.run("UPDATE keys SET expires_at=?, status='active', duration_days=COALESCE(duration_days,0)+? WHERE id=?", exp, days, k.id); await ev(k.id, k.account_id, 'renewed', days, 'vencimento anterior: ' + (k.expires_at ? new Date(k.expires_at).toISOString() : '-'), 'admin'); await alog('keys.renew', '#' + k.id, '+' + days + ' dias', ip); });
    return await keyView(await getKey(id));
  }
  async function renewAccount(accountId, days, ip) {
    const cur = await currentKey(accountId); if (!cur) throw httpErr(409, 'Esta conta ainda não tem KEY. Conceda uma KEY nova.');
    return await renewKey(cur.id, days, ip);
  }
  async function setDuration(id, daysIn, ip) {
    const k = await getKey(id), days = normDays(daysIn), now = clock();
    if (k.status === 'revoked') throw httpErr(409, 'KEY revogada.');
    await db.tx(async () => {
      if (days == null) await db.run("UPDATE keys SET kind='perm', duration_days=NULL, expires_at=NULL, status=CASE WHEN account_id IS NULL THEN 'available' ELSE 'active' END WHERE id=?", k.id);
      else if (!k.activated_at) await db.run("UPDATE keys SET kind='temp', duration_days=?, expires_at=NULL WHERE id=?", days, k.id);
      else { const exp = k.activated_at + days * DAY; await db.run("UPDATE keys SET kind='temp', duration_days=?, expires_at=?, status=? WHERE id=?", days, exp, exp > now ? 'active' : 'expired', k.id); }
      await ev(k.id, k.account_id, 'duration_changed', days, 'antes: ' + (k.kind === 'perm' ? 'permanente' : k.duration_days + ' dias'), 'admin'); await alog('keys.duration', '#' + k.id, days == null ? 'permanente' : days + ' dias', ip);
    });
    return await keyView(await getKey(id));
  }
  async function assign(id, accountId, ip) {
    const k = await getKey(id), acc = await db.get('SELECT * FROM accounts WHERE id=?', String(accountId || '').toUpperCase());
    if (!acc) throw httpErr(404, 'Conta não encontrada.');
    if (k.status !== 'available') throw httpErr(409, 'Só é possível vincular uma KEY disponível (nunca usada).');
    const norm = S.normalizeKey(await vault.decrypt(k.code_enc)); const r = await activate(acc, norm);
    await db.tx(async () => { await ev(k.id, acc.id, 'assigned', k.duration_days, 'vinculada pelo administrador', 'admin'); await alog('keys.assign', '#' + k.id, '→ ' + acc.id, ip); });
    return { result: r.code, key: await keyView(await getKey(id)) };
  }
  async function grant(accountId, a, ip) {
    const acc = await db.get('SELECT * FROM accounts WHERE id=?', String(accountId || '').toUpperCase()); if (!acc) throw httpErr(404, 'Conta não encontrada.');
    const made = await createKeys({ days: a.days, count: 1, note: 'concedida a ' + acc.id }, ip);
    const r = await assign(made[0].id, acc.id, ip); return r;
  }

  async function accountView(a) {
    const st = await statusOf(a.id), keys = (await db.get('SELECT COUNT(*) n FROM keys WHERE account_id=?', a.id)).n, d = await db.get('SELECT bytes, updated_at FROM account_data WHERE account_id=?', a.id);
    return { id: a.id, nickname: a.nickname, createdAt: a.created_at, lastSeen: a.last_seen, device: a.device, appVer: a.app_ver, status: st.status, plan: st.plan, permanent: st.permanent, keyHint: st.keyHint, expiresAt: st.expiresAt, daysLeft: st.daysLeft, keysCount: keys, dataBytes: d ? d.bytes : 0, dataAt: d ? d.updated_at : null };
  }
  async function listAccounts(q) {
    await sweep();
    const p = [], where = []; if (q.search) { const s = '%' + String(q.search).slice(0, 60).replace(/[%_]/g, '') + '%'; where.push('(a.id LIKE ? OR a.nickname LIKE ? OR a.device LIKE ? OR EXISTS (SELECT 1 FROM keys k WHERE k.account_id=a.id AND k.hint LIKE ?))'); p.push(s, s, s, s); }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '', page = Math.max(1, +q.page || 1), size = Math.min(100, Math.max(5, +q.size || 25));
    const total = (await db.get('SELECT COUNT(*) n FROM accounts a' + w, ...p)).n;
    let items = await Promise.all((await db.all('SELECT a.* FROM accounts a' + w + ' ORDER BY a.created_at DESC LIMIT ? OFFSET ?', ...p, size, (page - 1) * size)).map(accountView));
    if (q.status && q.status !== 'all') items = items.filter(x => x.status === q.status);
    return { total, page, size, items };
  }
  async function accountDetail(id) {
    const a = await db.get('SELECT * FROM accounts WHERE id=?', String(id || '').toUpperCase()); if (!a) throw httpErr(404, 'Conta não encontrada.');
    const keys = await Promise.all((await db.all('SELECT * FROM keys WHERE account_id=? ORDER BY id DESC', a.id)).map(keyView));
    const events = await db.all('SELECT * FROM key_events WHERE account_id=? ORDER BY ts DESC, id DESC LIMIT 100', a.id);
    return { account: await accountView(a), keys, events, renewals: events.filter(e => e.type === 'renewed' || e.type === 'activated' || e.type === 'assigned') };
  }

  async function stats() {
    await sweep();
    const now = clock(), c = async (w, ...p) => (await db.get('SELECT COUNT(*) n FROM keys' + (w ? ' WHERE ' + w : ''), ...p)).n;
    const since = now - 14 * DAY, days = [];
    for (let i = 13; i >= 0; i--) { const t0 = new Date(now - i * DAY); t0.setUTCHours(0, 0, 0, 0); const a = t0.getTime(); days.push({ day: a, n: (await db.get("SELECT COUNT(*) n FROM key_events WHERE type='activated' AND ts>=? AND ts<?", a, a + DAY)).n }); }
    return { total: await c(), active: await c("status='active'"), expired: await c("status='expired'"), permanent: await c("kind='perm'"), available: await c("status='available'"), revoked: await c("status='revoked'"), consumed: await c("status='consumed'"),
      accounts: (await db.get('SELECT COUNT(*) n FROM accounts')).n, recent: await db.all("SELECT e.*, k.hint FROM key_events e LEFT JOIN keys k ON k.id=e.key_id WHERE e.type IN ('activated','renewed','assigned') ORDER BY e.ts DESC, e.id DESC LIMIT 8"), perDay: days, since };
  }
  async function history(q) {
    const where = [], p = [];
    if (q.type && q.type !== 'all') { where.push('e.type=?'); p.push(q.type); }
    if (q.search) { const s = '%' + String(q.search).slice(0, 60).replace(/[%_]/g, '') + '%'; where.push('(e.account_id LIKE ? OR k.hint LIKE ? OR e.detail LIKE ? OR k.note LIKE ?)'); p.push(s, s, s, s); }
    if (q.key) { where.push('e.key_id=?'); p.push(+q.key); }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '', page = Math.max(1, +q.page || 1), size = Math.min(100, Math.max(5, +q.size || 30));
    const total = (await db.get('SELECT COUNT(*) n FROM key_events e LEFT JOIN keys k ON k.id=e.key_id' + w, ...p)).n;
    const items = await db.all('SELECT e.id, e.ts, e.type, e.days, e.detail, e.actor, e.key_id, e.account_id, k.hint FROM key_events e LEFT JOIN keys k ON k.id=e.key_id' + w + ' ORDER BY e.ts DESC, e.id DESC LIMIT ? OFFSET ?', ...p, size, (page - 1) * size);
    return { total, page, size, items };
  }
  async function adminLog(q) { const page = Math.max(1, +q.page || 1), size = 30; return { total: (await db.get('SELECT COUNT(*) n FROM admin_log')).n, page, size, items: await db.all('SELECT * FROM admin_log ORDER BY id DESC LIMIT ? OFFSET ?', size, (page - 1) * size) }; }

  /* ---------------------------------------------------------------- progresso do jogador (dados na conta) */
  async function saveData(acc, json) {
    const s = typeof json === 'string' ? json : JSON.stringify(json);
    if (bytes(s) > MAX_DATA) throw httpErr(413, 'Os dados passam do limite de ' + Math.round(MAX_DATA / 1048576) + ' MB.');
    JSON.parse(s);
    await db.run('INSERT INTO account_data (account_id, data, updated_at, bytes) VALUES (?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at, bytes=excluded.bytes', acc.id, s, clock(), bytes(s));
    return { bytes: bytes(s), updatedAt: clock() };
  }
  async function loadData(acc) { const r = await db.get('SELECT data, updated_at, bytes FROM account_data WHERE account_id=?', acc.id); return r ? { data: JSON.parse(r.data), updatedAt: r.updated_at, bytes: r.bytes } : null; }

  return { sweep, register, rotateRecovery, authAccount, touch, setNickname, recover, statusOf, activate, createKeys, listKeys, revealKey, revoke, unrevoke, renewKey, renewAccount, setDuration, assign, grant, listAccounts, accountDetail, stats, history, adminLog, alog, saveData, loadData, getKey, keyView, httpErr, DAY };
}
export { create, DAY };

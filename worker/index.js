/* JHÔNATA SENSI — KEY MANAGER · Cloudflare Worker (API + painel estático) com banco D1. */
import * as S from './security.js';
import { create as createService } from './service.js';
import { SCHEMA, migrate } from './schema.js';

const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const httpErr = (status, msg) => { const e = new Error(msg); e.status = status; return e; };
const json = (code, obj, extra) => new Response(JSON.stringify(obj), { status: code, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra || {}) });

/* adaptador D1 → interface {run,get,all,tx} usada pelo serviço */
function d1(DB) {
  const st = (sql, p) => DB.prepare(sql).bind(...p.map(v => (v === undefined ? null : v)));
  return {
    async run(sql, ...p) { const r = await st(sql, p).run(); return { lastInsertRowid: r.meta.last_row_id, changes: r.meta.changes }; },
    async get(sql, ...p) { return (await st(sql, p).first()) || null; },
    async all(sql, ...p) { return (await st(sql, p).all()).results; },
    async tx(fn) { return fn(); } /* D1 não tem transação interativa: a única corrida crítica (ativar a mesma KEY) é protegida por UPDATE condicional */
  };
}

/* limite de tentativas em D1 (vale entre instâncias do Worker) */
function limiter(db, name, limit, windowMs, blockMs, now) {
  return {
    async check(k) { const e = await db.get('SELECT * FROM rate WHERE k=?', name + ':' + k); return e && e.until > now() ? e.until - now() : 0; },
    async hit(k) {
      const key = name + ':' + k, t = now(); let e = await db.get('SELECT * FROM rate WHERE k=?', key);
      if (!e || (e.until && e.until <= t) || t - e.first > windowMs) e = { n: 0, first: t, until: 0 };
      e.n++; if (e.n >= limit) e.until = t + blockMs;
      await db.run('INSERT INTO rate (k, n, first, until) VALUES (?,?,?,?) ON CONFLICT(k) DO UPDATE SET n=excluded.n, first=excluded.first, until=excluded.until', key, e.n, e.first, e.until);
    },
    async reset(k) { await db.run('DELETE FROM rate WHERE k=?', name + ':' + k); }
  };
}

const ready = new WeakMap(); /* por binding DB: esquema aplicado 1x por instância */
async function init(env) {
  if (ready.has(env.DB)) return ready.get(env.DB);
  const p = (async () => {
    await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q))); await migrate(env.DB);
    if (!env.SECRET || String(env.SECRET).length < 32) throw httpErr(500, 'Servidor sem SECRET (32+ caracteres). Cadastre o segredo SECRET no Cloudflare.');
    return { vault: await S.makeVault(String(env.SECRET)) };
  })();
  ready.set(env.DB, p); p.catch(() => ready.delete(env.DB)); return p;
}

async function handle(request, env) {
  const now = env.__now || (() => Date.now()), url = new URL(request.url), path = url.pathname, q = Object.fromEntries(url.searchParams);
  const prod = env.PRODUCTION !== '0' && env.PRODUCTION !== '', origins = String(env.APP_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const hours = +env.SESSION_HOURS || 8, db = d1(env.DB);
  const ipOf = () => request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '?';

  function corsHeaders() {
    const o = request.headers.get('origin'); if (!o) return {};
    if (origins.includes('*') || origins.includes(o)) return { 'Access-Control-Allow-Origin': origins.includes('*') ? '*' : o, 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Install-Id', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '600' };
    return null;
  }
  if (path === '/api/health') return json(200, { ok: true, name: 'jhonata-sensi-key-manager', runtime: 'cloudflare-worker', time: now() }, corsHeaders() || {});
  if (!path.startsWith('/api/')) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'Método não permitido.' });
    const r = await env.ASSETS.fetch(request); const h = new Headers(r.headers); Object.keys(SEC).forEach(k => h.set(k, SEC[k])); return new Response(r.body, { status: r.status, headers: h });
  }
  const { vault } = await init(env), svc = createService(db, vault, { now });
  const readBody = async max => {
    if (request.method === 'GET') return {};
    if (!/application\/json/i.test(request.headers.get('content-type') || '')) throw httpErr(415, 'Envie JSON.');
    const t = await request.text(); if (t.length > max) throw httpErr(413, 'Corpo grande demais.'); if (!t) return {};
    try { return JSON.parse(t); } catch (e) { throw httpErr(400, 'JSON inválido.'); }
  };
  const ckName = prod ? '__Host-jsk' : 'jsk';
  const setCookie = (t, maxAge) => ({ 'Set-Cookie': ckName + '=' + t + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (prod ? '; Secure' : '') });
  const cookie = () => { const m = new RegExp('(?:^|;\\s*)' + ckName + '=([^;]+)').exec(request.headers.get('cookie') || ''); return m ? m[1] : null; };

  /* ---------------- administrador ---------------- */
  async function admin(p) {
    const addr = ipOf();
    if (!(await db.get('SELECT 1 x FROM admin WHERE id=1')) && env.ADMIN_PASSWORD) {
      if (String(env.ADMIN_PASSWORD).length < 8) throw httpErr(500, 'ADMIN_PASSWORD precisa ter 8+ caracteres.');
      await db.run('INSERT OR IGNORE INTO admin (id, pass_hash, updated_at) VALUES (1,?,?)', await S.hashPassword(String(env.ADMIN_PASSWORD)), now());
    }
    const loginLim = limiter(db, 'login', 5, 15 * 60000, 15 * 60000, now);
    if (p === '/login' && request.method === 'POST') {
      const lk = await loginLim.check(addr); if (lk) return json(429, { error: 'Muitas tentativas. Aguarde ' + Math.ceil(lk / 60000) + ' min.' });
      if (request.headers.get('x-requested-with') !== 'keymanager') throw httpErr(403, 'Requisição bloqueada.');
      const b = await readBody(2048), row = await db.get('SELECT pass_hash FROM admin WHERE id=1');
      const okp = row && typeof b.password === 'string' && b.password.length < 200 && await S.verifyPassword(b.password, row.pass_hash);
      if (!okp) { await loginLim.hit(addr); await svc.alog('login.fail', null, null, addr); return json(401, { error: 'Senha incorreta.' }); }
      await loginLim.reset(addr);
      const t = S.token(32); await db.run('INSERT INTO sessions (id, created_at, expires_at, ip, ua) VALUES (?,?,?,?,?)', await S.sha256(t), now(), now() + hours * 3600000, addr, String(request.headers.get('user-agent') || '').slice(0, 120));
      await svc.alog('login.ok', null, null, addr);
      return json(200, { ok: true }, setCookie(t, hours * 3600));
    }
    const tok = cookie(); let s = null;
    if (tok && /^[A-Za-z0-9_-]{30,80}$/.test(tok)) { s = await db.get('SELECT * FROM sessions WHERE id=?', await S.sha256(tok)); if (s && s.expires_at <= now()) { await db.run('DELETE FROM sessions WHERE id=?', s.id); s = null; } }
    if (!s) throw httpErr(401, 'Sessão expirada. Entre novamente.');
    if (request.method !== 'GET' && request.headers.get('x-requested-with') !== 'keymanager') throw httpErr(403, 'Requisição bloqueada.');
    if (p === '/logout' && request.method === 'POST') { await db.run('DELETE FROM sessions WHERE id=?', s.id); await svc.alog('logout', null, null, addr); return json(200, { ok: true }, setCookie('', 0)); }
    if (p === '/me') return json(200, { role: 'DESENVOLVEDOR', name: 'Jhônata', system: 'JHÔNATA SENSI', area: 'Administração de Keys', serverTime: now(), sessionExpires: s.expires_at });
    if (p === '/stats') return json(200, await svc.stats());
    if (p === '/keys' && request.method === 'GET') return json(200, await svc.listKeys(q));
    if (p === '/keys' && request.method === 'POST') { const b = await readBody(400000); return json(201, { keys: await svc.createKeys(b, addr) }); }
    let m;
    if ((m = /^\/keys\/(\d+)\/(reveal|revoke|unrevoke|renew|duration|assign|devices|profile)$/.exec(p)) && request.method === 'POST') {
      const id = +m[1], b = await readBody(m[2] === 'profile' ? 400000 : 2048);
      if (m[2] === 'devices') return json(200, await svc.setDeviceLimit(id, b.max, addr));
      if (m[2] === 'profile') return json(200, await svc.setProfile({ keyId: id }, b, addr));
      if (m[2] === 'reveal') return json(200, { code: await svc.revealKey(id, addr) });
      if (m[2] === 'revoke') return json(200, await svc.revoke(id, addr));
      if (m[2] === 'unrevoke') return json(200, await svc.unrevoke(id, addr));
      if (m[2] === 'renew') return json(200, await svc.renewKey(id, b.days, addr));
      if (m[2] === 'duration') return json(200, await svc.setDuration(id, b.days, addr));
      return json(200, await svc.assign(id, b.accountId, addr));
    }
    if (p === '/accounts') return json(200, await svc.listAccounts(q));
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})$/.exec(p)) && request.method === 'GET') return json(200, await svc.accountDetail(m[1]));
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})\/(renew|grant)$/.exec(p)) && request.method === 'POST') {
      const b = await readBody(2048);
      if (m[2] === 'renew') return json(200, await svc.renewAccount(m[1], b.days, addr));
      return json(201, await svc.grant(m[1], b, addr));
    }
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})\/profile$/.exec(p))) {
      if (request.method === 'GET') return json(200, await svc.getProfile({ accountId: m[1] }));
      if (request.method === 'POST') return json(200, await svc.setProfile({ accountId: m[1] }, await readBody(400000), addr));
    }
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})\/devices\/(\d+)\/unlink$/.exec(p)) && request.method === 'POST') { await readBody(512); return json(200, await svc.unlinkDevice(m[1], m[2], addr)); }
    if ((m = /^\/avatar\/(account|key)\/([A-Z0-9-]+)$/.exec(p)) && request.method === 'GET') {
      const a = await svc.avatarOf(m[1] === 'account' ? { accountId: m[2] } : { keyId: +m[2] }); if (!a) return new Response(null, { status: 404 });
      return new Response(Uint8Array.from(atob(a.b64), c => c.charCodeAt(0)), { headers: { 'Content-Type': a.mime, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (p === '/history') return json(200, await svc.history(q));
    if (p === '/log') return json(200, await svc.adminLog(q));
    if (p === '/password' && request.method === 'POST') {
      const b = await readBody(2048), row = await db.get('SELECT pass_hash FROM admin WHERE id=1');
      if (!(await S.verifyPassword(String(b.current || ''), row.pass_hash))) throw httpErr(403, 'Senha atual incorreta.');
      const n = String(b.next || ''); if (n.length < 10 || n.length > 128 || !/[a-z]/i.test(n) || !/\d/.test(n)) throw httpErr(400, 'A nova senha precisa de 10+ caracteres, com letras e números.');
      await db.run('UPDATE admin SET pass_hash=?, updated_at=? WHERE id=1', await S.hashPassword(n), now());
      await db.run('DELETE FROM sessions WHERE id<>?', s.id); await svc.alog('password.change', null, 'demais sessões encerradas', addr);
      return json(200, { ok: true });
    }
    throw httpErr(404, 'Rota não encontrada.');
  }

  /* ---------------- aplicativo ---------------- */
  async function app(p) {
    try { return await appInner(p); }
    catch (e) { const ch = corsHeaders() || {}, st = e.status || 500; if (st === 500) console.error('[erro]', e && e.stack || e); return json(st, { error: st === 500 && !e.status ? 'Erro interno no servidor.' : e.message, code: e.code }, ch); }
  }
  async function appInner(p) {
    const addr = ipOf(), ch = corsHeaders(); if (ch === null) return json(403, { error: 'Origem não permitida.' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
    const wrap = r => { Object.keys(ch).forEach(k => r.headers.set(k, ch[k])); return r; };
    const actLim = limiter(db, 'act', 10, 10 * 60000, 10 * 60000, now), regLim = limiter(db, 'reg', 10, 60 * 60000, 60 * 60000, now), recLim = limiter(db, 'rec', 5, 30 * 60000, 60 * 60000, now);
    if (p === '/register' && request.method === 'POST') {
      if (await regLim.check(addr)) return wrap(json(429, { error: 'Muitas contas criadas deste aparelho. Tente mais tarde.' }));
      await regLim.hit(addr); return wrap(json(201, await svc.register(await readBody(2048), request.headers.get('x-install-id'), request.headers.get('user-agent'))));
    }
    if (p === '/recover' && request.method === 'POST') {
      if (await recLim.check(addr)) return wrap(json(429, { error: 'Muitas tentativas. Aguarde.' }));
      const b = await readBody(2048), r = await svc.recover(b.accountId, b.recovery, request.headers.get('x-install-id'), request.headers.get('user-agent'));
      if (!r) { await recLim.hit(addr); return wrap(json(401, { error: 'ID da conta ou código de recuperação incorreto.' })); }
      await recLim.reset(addr); return wrap(json(200, Object.assign(r, { access: await svc.statusOf(r.accountId) })));
    }
    const acc = await svc.authAccount(request.headers.get('authorization'), request.headers.get('x-install-id'), request.headers.get('user-agent')); if (!acc) return wrap(json(401, { error: 'Conta não reconhecida.' }));
    if (p === '/status') { const b = request.method === 'POST' ? await readBody(1024) : {}; await svc.touch(acc, b); return wrap(json(200, { nickname: acc.nickname, access: await svc.statusOf(acc.id) })); }
    if (p === '/activate' && request.method === 'POST') {
      if (await actLim.check(acc.id)) return wrap(json(429, { ok: false, code: 'rate', error: 'Muitas tentativas. Aguarde alguns minutos.' }));
      const b = await readBody(1024), r = await svc.activate(acc, b.key);
      if (!r.ok) await actLim.hit(acc.id); else await actLim.reset(acc.id);
      return wrap(json(200, r));
    }
    if (p === '/recovery' && request.method === 'POST') return wrap(json(200, { recovery: await svc.rotateRecovery(acc) }));
    if (p === '/profile' && request.method === 'POST') { const b = await readBody(1024); await svc.setNickname(acc, b.nickname); return wrap(json(200, { ok: true })); }
    if (p === '/avatar' && request.method === 'GET') {
      const a = await svc.avatarOf({ accountId: acc.id }); if (!a) return wrap(json(404, { error: 'Sem foto.' }));
      return wrap(json(200, { ver: a.ver, avatar: 'data:' + a.mime + ';base64,' + a.b64 }));
    }
    if (p === '/stats' && request.method === 'PUT') return wrap(json(200, await svc.saveStats(acc, await readBody(8192))));
    if (p === '/data' && request.method === 'PUT') return wrap(json(200, await svc.saveData(acc, await readBody(2.5 * 1048576))));
    if (p === '/data' && request.method === 'GET') return wrap(json(200, (await svc.loadData(acc)) || { data: null }));
    throw httpErr(404, 'Rota não encontrada.');
  }

  if (path.startsWith('/api/app/')) return app(path.slice(8));
  if (path.startsWith('/api/admin/')) { const r = await admin(path.slice(10)); Object.keys(SEC).forEach(k => r.headers.set(k, SEC[k])); return r; }
  throw httpErr(404, 'Rota não encontrada.');
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (e) { const st = e.status || 500; if (st === 500) console.error('[erro]', e && e.stack || e); return json(st, { error: st === 500 && !e.status ? 'Erro interno no servidor.' : e.message, code: e.code }); }
  },
  /* limpeza diária opcional (cron): sessões vencidas e limites antigos */
  async scheduled(event, env) { const t = Date.now(); await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(t), env.DB.prepare('DELETE FROM rate WHERE until<? AND first<?').bind(t, t - 3600000)]); }
};
export { handle };

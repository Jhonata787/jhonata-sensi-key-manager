'use strict';
/* JHÔNATA SENSI — KEY MANAGER · servidor HTTP (sem dependências). */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const S = require('./security'), DB = require('./db'), Svc = require('./service');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

function createApp(cfg) {
  cfg = Object.assign({ dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'), port: +process.env.PORT || 3000, production: process.env.NODE_ENV === 'production',
    trustProxy: process.env.TRUST_PROXY === '1', origins: (process.env.APP_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
    adminPassword: process.env.ADMIN_PASSWORD || '', secret: process.env.SECRET || '', sessionHours: 8, now: null, quiet: false }, cfg || {});
  const now = cfg.now || (() => Date.now());
  const db = DB.open(cfg.dataDir);

  /* SECRET: variável de ambiente; sem ela, gera e guarda num arquivo (fora do código, fora do git) */
  let secret = cfg.secret;
  if (!secret && cfg.dataDir !== ':memory:') {
    const f = path.join(cfg.dataDir, 'secret.key');
    if (fs.existsSync(f)) secret = fs.readFileSync(f, 'utf8').trim();
    else { secret = crypto.randomBytes(48).toString('base64url'); fs.writeFileSync(f, secret, { mode: 0o600 }); }
  }
  if (!secret) secret = crypto.randomBytes(48).toString('base64url');
  if (secret.length < 32) throw new Error('SECRET precisa ter pelo menos 32 caracteres.');
  const vault = S.makeVault(secret), svc = Svc.create(db, vault, { now });

  /* senha do administrador: só entra via variável de ambiente, vira hash scrypt e nunca é gravada em texto */
  let bootstrapped = false;
  if (!db.get('SELECT 1 FROM admin WHERE id=1') && cfg.adminPassword) {
    if (cfg.adminPassword.length < 8) throw new Error('ADMIN_PASSWORD precisa ter pelo menos 8 caracteres.');
    db.run('INSERT INTO admin (id, pass_hash, updated_at) VALUES (1,?,?)', S.hashPassword(cfg.adminPassword), now()); bootstrapped = true;
  }
  const wrap = l => ({ check: k => { const r = l.check(k, now()); return r.ok ? 0 : r.retryMs; }, hit: k => l.hit(k, now()), reset: k => l.reset(k), sweep: () => l.sweep(now()) });
  const loginLim = wrap(S.makeLimiter(5, 15 * 60000, 15 * 60000)), actLim = wrap(S.makeLimiter(10, 10 * 60000, 10 * 60000)), regLim = wrap(S.makeLimiter(10, 60 * 60000, 60 * 60000)), recLim = wrap(S.makeLimiter(5, 30 * 60000, 60 * 60000));
  const pubDir = path.join(__dirname, '..', 'public');

  const ip = req => (cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  function send(res, code, obj, extra) { const b = JSON.stringify(obj); res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b) }, extra || {})); res.end(b); }
  function body(req, max) {
    return new Promise((ok, no) => {
      const ct = String(req.headers['content-type'] || ''); if (req.method !== 'GET' && !/application\/json/i.test(ct)) return no(httpErr(415, 'Envie JSON.'));
      let n = 0; const ch = [];
      req.on('data', c => { n += c.length; if (n > max) { no(httpErr(413, 'Corpo grande demais.')); req.destroy(); } else ch.push(c); });
      req.on('end', () => { if (!ch.length) return ok({}); try { ok(JSON.parse(Buffer.concat(ch).toString('utf8'))); } catch (e) { no(httpErr(400, 'JSON inválido.')); } });
      req.on('error', no);
    });
  }
  function httpErr(status, msg) { const e = new Error(msg); e.status = status; return e; }

  /* ---------- sessão do administrador ---------- */
  function cookie(req, name) { const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(req.headers.cookie || ''); return m ? m[1] : null; }
  function session(req) {
    const t = cookie(req, cfg.production ? '__Host-jsk' : 'jsk'); if (!t || !/^[A-Za-z0-9_-]{30,80}$/.test(t)) return null;
    const s = db.get('SELECT * FROM sessions WHERE id=?', S.sha256(t)); if (!s) return null;
    if (s.expires_at <= now()) { db.run('DELETE FROM sessions WHERE id=?', s.id); return null; } return s;
  }
  const ckName = () => (cfg.production ? '__Host-jsk' : 'jsk');
  function setCookie(t, maxAge) { return ckName() + '=' + t + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (cfg.production ? '; Secure' : ''); }

  function requireAdmin(req) {
    const s = session(req); if (!s) throw httpErr(401, 'Sessão expirada. Entre novamente.');
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'keymanager') throw httpErr(403, 'Requisição bloqueada.');
    return s;
  }

  /* ---------- rotas do administrador (/api/admin/*) ---------- */
  async function admin(req, res, p, q) {
    const addr = ip(req);
    if (p === '/login' && req.method === 'POST') {
      const lk = loginLim.check(addr); if (lk) return send(res, 429, { error: 'Muitas tentativas. Aguarde ' + Math.ceil(lk / 60000) + ' min.' });
      if (req.headers['x-requested-with'] !== 'keymanager') throw httpErr(403, 'Requisição bloqueada.');
      const b = await body(req, 2048), row = db.get('SELECT pass_hash FROM admin WHERE id=1');
      const okp = row && typeof b.password === 'string' && b.password.length < 200 && S.verifyPassword(b.password, row.pass_hash);
      if (!okp) { loginLim.hit(addr); svc.alog('login.fail', null, null, addr); return send(res, 401, { error: 'Senha incorreta.' }); }
      loginLim.reset(addr);
      const t = S.token(32); db.run('INSERT INTO sessions (id, created_at, expires_at, ip, ua) VALUES (?,?,?,?,?)', S.sha256(t), now(), now() + cfg.sessionHours * 3600000, addr, String(req.headers['user-agent'] || '').slice(0, 120));
      svc.alog('login.ok', null, null, addr);
      return send(res, 200, { ok: true }, { 'Set-Cookie': setCookie(t, cfg.sessionHours * 3600) });
    }
    const s = requireAdmin(req);
    if (p === '/logout' && req.method === 'POST') { db.run('DELETE FROM sessions WHERE id=?', s.id); svc.alog('logout', null, null, addr); return send(res, 200, { ok: true }, { 'Set-Cookie': setCookie('', 0) }); }
    if (p === '/me') return send(res, 200, { role: 'DESENVOLVEDOR', name: 'Jhônata', system: 'JHÔNATA SENSI', area: 'Administração de Keys', serverTime: now(), sessionExpires: s.expires_at });
    if (p === '/stats') return send(res, 200, svc.stats());
    if (p === '/keys' && req.method === 'GET') return send(res, 200, svc.listKeys(q));
    if (p === '/keys' && req.method === 'POST') { const b = await body(req, 4096); return send(res, 201, { keys: svc.createKeys(b, addr) }); }
    let m;
    if ((m = /^\/keys\/(\d+)\/(reveal|revoke|unrevoke|renew|duration|assign)$/.exec(p)) && req.method === 'POST') {
      const id = +m[1], b = await body(req, 2048);
      if (m[2] === 'reveal') return send(res, 200, { code: svc.revealKey(id, addr) });
      if (m[2] === 'revoke') return send(res, 200, svc.revoke(id, addr));
      if (m[2] === 'unrevoke') return send(res, 200, svc.unrevoke(id, addr));
      if (m[2] === 'renew') return send(res, 200, svc.renewKey(id, b.days, addr));
      if (m[2] === 'duration') return send(res, 200, svc.setDuration(id, b.days, addr));
      return send(res, 200, svc.assign(id, b.accountId, addr));
    }
    if (p === '/accounts') return send(res, 200, svc.listAccounts(q));
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})$/.exec(p)) && req.method === 'GET') return send(res, 200, svc.accountDetail(m[1]));
    if ((m = /^\/accounts\/(JS-[0-9A-Z]{5}-[0-9A-Z]{5})\/(renew|grant)$/.exec(p)) && req.method === 'POST') {
      const b = await body(req, 2048);
      if (m[2] === 'renew') { const k = svc.renewAccount(m[1], b.days, addr); return send(res, 200, k); }
      return send(res, 201, svc.grant(m[1], b, addr));
    }
    if (p === '/history') return send(res, 200, svc.history(q));
    if (p === '/log') return send(res, 200, svc.adminLog(q));
    if (p === '/password' && req.method === 'POST') {
      const b = await body(req, 2048), row = db.get('SELECT pass_hash FROM admin WHERE id=1');
      if (!S.verifyPassword(String(b.current || ''), row.pass_hash)) throw httpErr(403, 'Senha atual incorreta.');
      const n = String(b.next || ''); if (n.length < 10 || n.length > 128 || !/[a-z]/i.test(n) || !/\d/.test(n)) throw httpErr(400, 'A nova senha precisa de 10+ caracteres, com letras e números.');
      db.run('UPDATE admin SET pass_hash=?, updated_at=? WHERE id=1', S.hashPassword(n), now());
      db.run('DELETE FROM sessions WHERE id<>?', s.id); svc.alog('password.change', null, 'demais sessões encerradas', addr);
      return send(res, 200, { ok: true });
    }
    throw httpErr(404, 'Rota não encontrada.');
  }

  /* ---------- rotas do aplicativo (/api/app/*): validação só aqui ---------- */
  async function app(req, res, p) {
    const addr = ip(req);
    if (p === '/register' && req.method === 'POST') {
      const lk = regLim.check(addr); if (lk) return send(res, 429, { error: 'Muitas contas criadas deste aparelho. Tente mais tarde.' });
      regLim.hit(addr); const b = await body(req, 2048); return send(res, 201, svc.register(b));
    }
    if (p === '/recover' && req.method === 'POST') {
      const lk = recLim.check(addr); if (lk) return send(res, 429, { error: 'Muitas tentativas. Aguarde.' });
      const b = await body(req, 2048), r = svc.recover(b.accountId, b.recovery);
      if (!r) { recLim.hit(addr); return send(res, 401, { error: 'ID da conta ou código de recuperação incorreto.' }); }
      recLim.reset(addr); return send(res, 200, Object.assign(r, { access: svc.statusOf(r.accountId) }));
    }
    const acc = svc.authAccount(req.headers.authorization); if (!acc) throw httpErr(401, 'Conta não reconhecida.');
    if (p === '/status') { const b = req.method === 'POST' ? await body(req, 1024) : {}; svc.touch(acc, b); return send(res, 200, { nickname: acc.nickname, access: svc.statusOf(acc.id) }); }
    if (p === '/activate' && req.method === 'POST') {
      const lk = actLim.check(acc.id); if (lk) return send(res, 429, { ok: false, code: 'rate', error: 'Muitas tentativas. Aguarde alguns minutos.' });
      const b = await body(req, 1024), r = svc.activate(acc, b.key);
      if (!r.ok) actLim.hit(acc.id); else actLim.reset(acc.id);
      return send(res, 200, r);
    }
    if (p === '/recovery' && req.method === 'POST') return send(res, 200, { recovery: svc.rotateRecovery(acc) });
    if (p === '/profile' && req.method === 'POST') { const b = await body(req, 1024); svc.setNickname(acc, b.nickname); return send(res, 200, { ok: true }); }
    if (p === '/data' && req.method === 'PUT') { const b = await body(req, 2.5 * 1048576); return send(res, 200, svc.saveData(acc, b)); }
    if (p === '/data' && req.method === 'GET') { const r = svc.loadData(acc); return send(res, 200, r || { data: null }); }
    throw httpErr(404, 'Rota não encontrada.');
  }

  function cors(req, res) {
    const o = req.headers.origin; if (!o) return true;
    if (cfg.origins.includes('*') || cfg.origins.includes(o)) { res.setHeader('Access-Control-Allow-Origin', cfg.origins.includes('*') ? '*' : o); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS'); res.setHeader('Access-Control-Max-Age', '600'); return true; }
    return false;
  }
  const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };

  function serveStatic(req, res, p) {
    if (p === '/') p = '/index.html';
    const f = path.normalize(path.join(pubDir, decodeURIComponent(p)));
    if (!f.startsWith(pubDir + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404, Object.assign({ 'Content-Type': 'text/plain' }, SEC)); return res.end('Não encontrado'); }
    res.writeHead(200, Object.assign({ 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': /\.(woff|png)$/.test(f) ? 'public, max-age=86400' : 'no-cache' }, SEC)); fs.createReadStream(f).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (cfg.production) {
        const proto = cfg.trustProxy ? req.headers['x-forwarded-proto'] : (req.socket.encrypted ? 'https' : 'http');
        if (proto !== 'https' && !/^\/api\/health/.test(req.url)) { res.writeHead(308, { Location: 'https://' + req.headers.host + req.url }); return res.end(); }
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      const u = new URL(req.url, 'http://x'), p = u.pathname, q = Object.fromEntries(u.searchParams);
      if (p === '/api/health') { cors(req, res); return send(res, 200, { ok: true, name: 'jhonata-sensi-key-manager', time: now() }); }
      if (p.startsWith('/api/app/')) {
        if (!cors(req, res)) return send(res, 403, { error: 'Origem não permitida.' });
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        return await app(req, res, p.slice(8));
      }
      if (p.startsWith('/api/admin/')) { Object.keys(SEC).forEach(k => res.setHeader(k, SEC[k])); return await admin(req, res, p.slice(10), q); }
      if (p.startsWith('/api/')) throw httpErr(404, 'Rota não encontrada.');
      if (req.method !== 'GET' && req.method !== 'HEAD') throw httpErr(405, 'Método não permitido.');
      serveStatic(req, res, p);
    } catch (e) {
      const st = e.status || 500; if (st === 500 && !cfg.quiet) console.error('[erro]', e);
      if (!res.headersSent) send(res, st, { error: st === 500 ? 'Erro interno no servidor.' : e.message });
    }
  });

  let timer = null, tsw = null;
  function start() {
    return new Promise(ok => server.listen(cfg.port, () => {
      timer = setInterval(() => { try { svc.sweep(); db.run('DELETE FROM sessions WHERE expires_at<?', now()); [loginLim, actLim, regLim, recLim].forEach(l => l.sweep && l.sweep()); } catch (e) {} }, 60000); timer.unref(); svc.sweep();
      if (!cfg.quiet) { console.log('JHÔNATA SENSI KEY MANAGER na porta ' + server.address().port); if (!db.get('SELECT 1 FROM admin WHERE id=1')) console.log('AVISO: nenhum administrador. Defina ADMIN_PASSWORD e reinicie.'); else if (bootstrapped) console.log('Administrador criado a partir de ADMIN_PASSWORD (guardado como hash).'); }
      ok(server.address().port);
    }));
  }
  function stop() { clearInterval(timer); return new Promise(ok => server.close(() => { try { db.close(); } catch (e) {} ok(); })); }
  return { server, db, svc, start, stop, vault };
}

module.exports = { createApp };
if (require.main === module) createApp().start();

'use strict';
/* Roda o Worker de verdade (worker/index.js) em Node: banco D1 simulado por node:sqlite (mesma API prepare/bind/first/all/run/batch)
   e um servidor HTTP que converte requisições em Request/Response. Interface igual à de server/index.js para reaproveitar tests/run.js. */
const http = require('http'), fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
function d1Shim(db) {
  const prep = sql => { let args = []; const o = { bind(...a) { args = a; return o; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async run() { const r = db.prepare(sql).run(...args); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; } }; return o; };
  return { prepare: prep, async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
function createApp(cfg) {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const raw = new DatabaseSync(path.join(cfg.dataDir, 'worker.db')); raw.exec('PRAGMA foreign_keys = ON');
  const env = { DB: d1Shim(raw), SECRET: 'x'.repeat(40), ADMIN_PASSWORD: cfg.adminPassword, APP_ORIGINS: (cfg.origins || []).join(','), SESSION_HOURS: cfg.sessionHours || 8, PRODUCTION: '0', __now: cfg.now,
    ASSETS: { fetch: async req => { const pub = path.join(__dirname, '..', 'public'); let p = decodeURIComponent(new URL(req.url).pathname); if (p === '/') p = '/index.html'; const f = path.normalize(path.join(pub, p)); if (!f.startsWith(pub + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return new Response('Não encontrado', { status: 404 }); const ext = path.extname(f), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff': 'font/woff' }; return new Response(fs.readFileSync(f), { status: 200, headers: { 'Content-Type': T[ext] || 'application/octet-stream' } }); } } };
  let server, mod;
  return {
    db: { get: (sql, ...p) => raw.prepare(sql).get(...p) || null, all: (sql, ...p) => raw.prepare(sql).all(...p) },
    async start() {
      mod = await import('../worker/index.js');
      server = http.createServer(async (req, res) => {
        const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
        const r = await mod.default.fetch(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
        const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); if (r.headers.getSetCookie) { const sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc; }
        res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
      });
      await new Promise(ok => server.listen(0, '127.0.0.1', ok)); return server.address().port;
    },
    stop() { return new Promise(ok => server.close(() => { try { raw.close(); } catch (e) {} ok(); })); }
  };
}
module.exports = { createApp };

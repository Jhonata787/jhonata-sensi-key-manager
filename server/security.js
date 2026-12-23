'use strict';
/* Criptografia e proteção: hash de senha (scrypt), tokens, KEYs aleatórias, cifra AES-GCM e limite de tentativas. Só usa o módulo crypto do Node. */
const crypto = require('crypto');

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; /* Crockford: sem I, L, O, U */

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const dk = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  return 'scrypt$16384$8$1$' + salt.toString('base64') + '$' + dk.toString('base64');
}
function verifyPassword(pw, stored) {
  try {
    const [alg, N, r, p, salt, hash] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const want = Buffer.from(hash, 'base64');
    const got = crypto.scryptSync(String(pw), Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p });
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch (e) { return false; }
}
function token(bytes) { return crypto.randomBytes(bytes || 32).toString('base64url'); }
function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function safeEqual(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }

/* KEY: 20 caracteres de 32 símbolos = 100 bits, escolhidos com randomInt (sem viés). Formato JSEN-XXXX-XXXX-XXXX-XXXX. */
function newKeyCode() {
  let s = ''; for (let i = 0; i < 20; i++) s += ALPHABET[crypto.randomInt(0, 32)];
  return 'JSEN-' + s.match(/.{4}/g).join('-');
}
function normalizeKey(input) {
  let s = String(input || '').toUpperCase().replace(/[\s-]+/g, '');
  if (s.startsWith('JSEN')) s = s.slice(4);
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(s) ? 'JSEN' + s : '';
}
function prettyKey(norm) { return 'JSEN-' + norm.slice(4).match(/.{4}/g).join('-'); }
/* Código de recuperação de conta: 24 caracteres, em 4 grupos de 6. */
function newRecoveryCode() { let s = ''; for (let i = 0; i < 24; i++) s += ALPHABET[crypto.randomInt(0, 32)]; return s.match(/.{6}/g).join('-'); }
function normalizeRecovery(input) { const s = String(input || '').toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[0-9A-HJKMNP-TV-Z]{24}$/.test(s) ? s : ''; }
function newAccountId() { let s = ''; for (let i = 0; i < 10; i++) s += ALPHABET[crypto.randomInt(0, 32)]; return 'JS-' + s.slice(0, 5) + '-' + s.slice(5); }

/* cifra para poder mostrar a KEY ao administrador depois (AES-256-GCM). A chave vem do SECRET do servidor. */
function makeVault(secret) {
  const key = crypto.createHash('sha256').update('jsm-vault|' + secret).digest();
  const pepper = crypto.createHash('sha256').update('jsm-pepper|' + secret).digest();
  return {
    encrypt(plain) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.'); },
    decrypt(blob) { try { const [iv, tag, ct] = String(blob).split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); } catch (e) { return ''; } },
    /* hash da KEY com pepper: um vazamento do banco não permite testar KEYs offline sem o SECRET */
    hmac(s) { return crypto.createHmac('sha256', pepper).update(String(s)).digest('hex'); }
  };
}

/* limitador de tentativas em memória: max `limit` eventos por janela; `block` ms de bloqueio depois de estourar */
function makeLimiter(limit, windowMs, blockMs) {
  const m = new Map();
  return {
    check(k, now) { now = now || Date.now(); const e = m.get(k); if (!e) return { ok: true }; if (e.until && e.until > now) return { ok: false, retryMs: e.until - now }; return { ok: true }; },
    hit(k, now) {
      now = now || Date.now(); let e = m.get(k); if (!e || (e.until && e.until <= now) || now - e.first > windowMs) e = { n: 0, first: now, until: 0 };
      e.n++; if (e.n >= limit) e.until = now + (blockMs || windowMs); m.set(k, e); return e.until > now ? { ok: false, retryMs: e.until - now } : { ok: true, left: limit - e.n };
    },
    reset(k) { m.delete(k); },
    sweep(now) { now = now || Date.now(); for (const [k, e] of m) if ((!e.until || e.until <= now) && now - e.first > windowMs) m.delete(k); }
  };
}
module.exports = { hashPassword, verifyPassword, token, sha256, safeEqual, newKeyCode, normalizeKey, prettyKey, newRecoveryCode, normalizeRecovery, newAccountId, makeVault, makeLimiter, ALPHABET };

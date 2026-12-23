/* Cloudflare Workers · criptografia com WebCrypto. Formatos de KEY, conta e recuperação idênticos aos do servidor Node. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u8 => { let s = ''; u8.forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = u8 => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const randSyms = n => { let s = ''; const r = rnd(n); for (let i = 0; i < n; i++) s += ALPHABET[r[i] & 31]; return s; }; /* 256 é múltiplo de 32: sem viés */

const ITER = 100000; /* limite do PBKDF2 no Workers */
async function pbkdf2(pw, salt, iter, len) {
  const k = await crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, len * 8));
}
function safeEqual(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function hashPassword(pw) { const salt = rnd(16); return 'pbkdf2$' + ITER + '$' + b64(salt) + '$' + b64(await pbkdf2(pw, salt, ITER, 32)); }
async function verifyPassword(pw, stored) {
  try { const [alg, it, salt, hash] = String(stored).split('$'); if (alg !== 'pbkdf2') return false; const want = unb64(hash); const got = await pbkdf2(pw, unb64(salt), +it, want.length); return safeEqual(b64(got), b64(want)); } catch (e) { return false; }
}
const token = bytes => b64url(rnd(bytes || 32));
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(String(s))));
const newKeyCode = () => 'JSEN-' + randSyms(20).match(/.{4}/g).join('-');
function normalizeKey(input) {
  let s = String(input || '').toUpperCase().replace(/[\s-]+/g, ''); if (s.startsWith('JSEN')) s = s.slice(4);
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(s) ? 'JSEN' + s : '';
}
const newRecoveryCode = () => randSyms(24).match(/.{6}/g).join('-');
const normalizeRecovery = input => { const s = String(input || '').toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[0-9A-HJKMNP-TV-Z]{24}$/.test(s) ? s : ''; };
const newAccountId = () => { const s = randSyms(10); return 'JS-' + s.slice(0, 5) + '-' + s.slice(5); };

/* cofre: AES-256-GCM (formato iv.tag.ct em base64, igual ao Node) e HMAC-SHA256 com pepper */
async function makeVault(secret) {
  const aes = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('jsm-vault|' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const mac = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('jsm-pepper|' + secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return {
    async encrypt(plain) { const iv = rnd(12), out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(String(plain)))); return [iv, out.slice(out.length - 16), out.slice(0, out.length - 16)].map(b64).join('.'); },
    async decrypt(blob) { try { const [iv, tag, ct] = String(blob).split('.').map(unb64); const j = new Uint8Array(ct.length + 16); j.set(ct); j.set(tag, ct.length); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aes, j)); } catch (e) { return ''; } },
    async hmac(s) { return hex(await crypto.subtle.sign('HMAC', mac, enc.encode(String(s)))); }
  };
}
export { hashPassword, verifyPassword, token, sha256, safeEqual, newKeyCode, normalizeKey, newRecoveryCode, normalizeRecovery, newAccountId, makeVault };

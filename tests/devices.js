'use strict';
/* Aparelhos por KEY, perfis (nome/foto), estatísticas e isolamento entre contas. Roda o Worker real (D1 simulado). */
process.removeAllListeners('warning');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { createApp } = require('./worker-harness');
let pass = 0, fail = 0;
const ok = async (n, f) => { try { await f(); pass++; console.log('  ok  ' + n); } catch (e) { fail++; console.log('  FALHA ' + n + '\n      ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n      ')); } };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kmd-')), A = createApp({ dataDir: dir, port: 0, quiet: true, adminPassword: 'Senha-Teste-1', origins: ['https://app.exemplo'], sessionHours: 200000 });
  const port = await A.start(), base = 'http://127.0.0.1:' + port; let cookie = '';
  const api = async (m, p, b, h) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ 'content-type': 'application/json', 'x-requested-with': 'keymanager' }, cookie ? { cookie } : {}, h || {}), body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); return { s: r.status, j, h: r.headers }; };
  const L = await api('POST', '/api/admin/login', { password: 'Senha-Teste-1' }); cookie = L.h.get('set-cookie').split(';')[0];
  const inst = () => 'inst_' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const reg = async (install) => { const r = await api('POST', '/api/app/register', { nickname: 'P' }, { 'x-install-id': install }); return { id: r.j.accountId, rec: r.j.recovery, auth: { authorization: 'Bearer ' + r.j.accountId + '.' + r.j.secret, 'x-install-id': install } }; };
  const mk = async (o) => (await api('POST', '/api/admin/keys', Object.assign({ days: 30, count: 1 }, o))).j;
  // JPEG mínimo válido (cabeçalho FFD8FF) e PNG 1x1
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const stat = a => api('GET', '/api/app/status', null, a.auth).then(r => r.j);

  await ok('KEY nasce com limite de aparelhos escolhido (1 a 20)', async () => { const r = await mk({ devices: 3 }); assert.equal(r.keys[0].maxDevices, 3); assert.equal((await mk({ devices: 0 })).error != null, true); assert.equal((await api('POST', '/api/admin/keys', { days: 1, devices: 21 })).s, 400); const d = await mk({}); assert.equal(d.keys[0].maxDevices, 1); });
  let U, K;
  await ok('ativação com 2 aparelhos: o 2º entra pela recuperação, o 3º é bloqueado com mensagem', async () => {
    const I1 = inst(), I2 = inst(), I3 = inst(); U = await reg(I1); K = (await mk({ devices: 2 })).keys[0];
    assert.equal((await api('POST', '/api/app/activate', { key: K.code }, U.auth)).j.ok, true);
    let s = await stat(U); assert.deepEqual(s.access.devices, { used: 1, max: 2 });
    const r2 = await api('POST', '/api/app/recover', { accountId: U.id, recovery: U.rec }, { 'x-install-id': I2 }); assert.equal(r2.s, 200); const B = { auth: { authorization: 'Bearer ' + U.id + '.' + r2.j.secret, 'x-install-id': I2 } };
    assert.equal((await stat(U)).access.status, 'active', 'aparelho 1 continua funcionando'); assert.equal((await stat(B)).access.devices.used, 2);
    const r3 = await api('POST', '/api/app/recover', { accountId: U.id, recovery: r2.j.recovery }, { 'x-install-id': I3 }); assert.equal(r3.s, 403); assert.equal(r3.j.code, 'devices'); assert(/dispositivos permitidos/.test(r3.j.error));
    U.B = B; U.I3 = I3; U.rec2 = r2.j.recovery;
  });
  await ok('o mesmo aparelho recuperando de novo não ocupa outra vaga', async () => { const r = await api('POST', '/api/app/recover', { accountId: U.id, recovery: U.rec2 }, { 'x-install-id': U.B.auth['x-install-id'] }); assert.equal(r.s, 200); assert.equal(r.j.access.devices.used, 2); U.B.auth.authorization = 'Bearer ' + U.id + '.' + r.j.secret; U.rec2 = r.j.recovery; });
  await ok('painel lista aparelhos com data, identificação e contagem', async () => { const d = (await api('GET', '/api/admin/accounts/' + U.id)).j; assert.equal(d.devices.length, 2); assert(d.devices[0].label && d.devices[0].linkedAt); assert.equal(d.account.devicesUsed, 2); assert.equal(d.account.devicesMax, 2); U.devs = d.devices; });
  await ok('desvincular aparelho: ele perde o acesso e a vaga volta', async () => {
    const dev = U.devs.find(x => true); const target = U.devs[0]; const r = await api('POST', '/api/admin/accounts/' + U.id + '/devices/' + target.id + '/unlink', {}); assert.equal(r.s, 200);
    const sA = await api('GET', '/api/app/status', null, U.auth), sB = await api('GET', '/api/app/status', null, U.B.auth); const bad = [sA, sB].filter(x => x.s === 401); assert.equal(bad.length, 1); assert.equal(bad[0].j.code, 'unlinked');
    assert.equal((await api('POST', '/api/admin/accounts/' + U.id + '/devices/' + target.id + '/unlink', {})).s, 409);
    const r3 = await api('POST', '/api/app/recover', { accountId: U.id, recovery: U.rec2 }, { 'x-install-id': U.I3 }); assert.equal(r3.s, 200, 'vaga liberada'); 
  });
  await ok('alterar limite de uma KEY já criada (e recusar baixar abaixo do uso)', async () => { assert.equal((await api('POST', '/api/admin/keys/' + K.id + '/devices', { max: 1 })).s, 409); const r = await api('POST', '/api/admin/keys/' + K.id + '/devices', { max: 5 }); assert.equal(r.s, 200); assert.equal(r.j.maxDevices, 5); assert.equal((await api('POST', '/api/admin/keys/' + K.id + '/devices', { max: 99 })).s, 400); });
  await ok('histórico registra vinculação, bloqueio, desvinculação e limite', async () => { const h = (await api('GET', '/api/admin/accounts/' + U.id)).j.events.map(e => e.type); for (const t of ['device_linked', 'device_blocked', 'device_unlinked', 'device_limit']) assert(h.includes(t), t); });
  await ok('conta antiga (sem aparelho registrado) é vinculada ao primeiro uso com identificador', async () => { const r = await api('POST', '/api/app/register', { nickname: 'Velha' }); const auth = { authorization: 'Bearer ' + r.j.accountId + '.' + r.j.secret }; assert.equal((await api('GET', '/api/app/status', null, auth)).s, 200); const i = inst(); assert.equal((await api('GET', '/api/app/status', null, Object.assign({ 'x-install-id': i }, auth))).s, 200); const j = inst(); const s2 = await api('GET', '/api/app/status', null, Object.assign({ 'x-install-id': j }, auth)); assert.equal(s2.s, 403); assert.equal(s2.j.code, 'devices'); });

  await ok('perfil: nome e foto criados junto com a KEY e entregues à conta na ativação', async () => {
    const r = await mk({ days: 10, devices: 1, profile: { name: 'Fulano Pro', avatar: PNG } }); assert.equal(r.keys.length, 1);
    const P = await reg(inst()); await api('POST', '/api/app/activate', { key: r.keys[0].code }, P.auth); const s = await stat(P); assert.equal(s.access.profile.name, 'Fulano Pro'); assert.equal(s.access.profile.hasAvatar, true);
    const av = await api('GET', '/api/app/avatar', null, P.auth); assert.equal(av.s, 200); assert(av.j.avatar.startsWith('data:image/png;base64,')); P.k = r.keys[0]; U.P = P;
  });
  await ok('perfil: admin altera nome e foto da conta e o app vê a nova versão', async () => { const P = U.P, v0 = (await stat(P)).access.profile.ver; assert.equal((await api('POST', '/api/admin/accounts/' + P.id + '/profile', { name: 'Novo Nome' })).s, 200); const s = (await stat(P)).access.profile; assert.equal(s.name, 'Novo Nome'); assert(s.ver > v0); assert.equal((await api('POST', '/api/admin/accounts/' + P.id + '/profile', { avatar: null })).s, 200); assert.equal((await stat(P)).access.profile.hasAvatar, false); assert.equal((await api('GET', '/api/app/avatar', null, P.auth)).s, 404); });
  await ok('upload seguro: formato, magic bytes e tamanho', async () => {
    const P = U.P, set = a => api('POST', '/api/admin/accounts/' + P.id + '/profile', { avatar: a });
    assert.equal((await set('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).s, 400); assert.equal((await set('data:image/png;base64,' + Buffer.from('isto nao e png').toString('base64'))).s, 400); assert.equal((await set('javascript:alert(1)')).s, 400);
    const big = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(220 * 1024, 1)]).toString('base64'); assert.equal((await set(big)).s, 413); assert.equal((await set(PNG)).s, 200);
  });
  await ok('privacidade: sem credencial não há perfil; avatar/stats só da própria conta; admin exige login', async () => {
    assert.equal((await api('GET', '/api/app/avatar')).s, 401); const O = await reg(inst()); assert.equal((await api('GET', '/api/app/avatar', null, O.auth)).s, 404);
    const bad = Object.assign({}, O.auth, { authorization: 'Bearer ' + U.P.id + '.' + 'x'.repeat(43) }); assert.equal((await api('GET', '/api/app/avatar', null, bad)).s, 401);
    const c = cookie; cookie = ''; assert.equal((await api('GET', '/api/admin/avatar/account/' + U.P.id)).s, 401); assert.equal((await api('POST', '/api/admin/accounts/' + U.P.id + '/profile', { name: 'x' })).s, 401); cookie = c;
  });
  await ok('estatísticas reais enviadas pelo app são validadas e aparecem no painel', async () => {
    const P = U.P; const r = await api('PUT', '/api/app/stats', { saved: 12, generations: 40, profiles: 3, favorites: 5, joinedAt: Date.now() - 86400000, activity: [{ day: '2026-12-20', n: 4 }, { day: 'lixo', n: 9 }, { day: '2026-12-21', n: -5 }] }, P.auth); assert.equal(r.s, 200);
    const d = (await api('GET', '/api/admin/accounts/' + P.id)).j; assert.equal(d.stats.saved, 12); assert.equal(d.stats.generations, 40); assert.equal(d.stats.activity.length, 2); assert.equal(d.stats.activity[1].n, 0);
  });
  await ok('lista de contas traz nome, foto, aparelhos', async () => { const r = (await api('GET', '/api/admin/accounts?search=' + U.P.id)).j.items[0]; assert.equal(r.name, 'Novo Nome'); assert.equal(r.devicesMax, 1); });
  await ok('KEY em lote com perfil é recusada (perfil é de uma KEY)', async () => { assert.equal((await api('POST', '/api/admin/keys', { days: 5, count: 3, profile: { name: 'x' } })).s, 400); });
  await A.stop(); fs.rmSync(dir, { recursive: true, force: true }); console.log('\n' + pass + ' ok, ' + fail + ' falhas'); process.exit(fail ? 1 : 0);
})();

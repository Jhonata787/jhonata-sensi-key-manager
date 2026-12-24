'use strict';
/* Teste de navegador real (Chrome headless) do painel 2.0 contra o Worker real (D1 simulado). Gera capturas em SHOTS=/pasta. */
process.removeAllListeners('warning');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { createApp } = require('./worker-harness');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kme-')), A = createApp({ dataDir: dir, port: 0, quiet: true, adminPassword: 'Senha-Teste-1' }); const port = await A.start(), base = 'http://127.0.0.1:' + port, shots = process.env.SHOTS;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = []; let n = 0; const ok = x => console.log('  ok  ' + x) || n++;
  const png = path.join(dir, 'foto.png'); // PNG 2x2 gerado na hora
  const zlib = require('zlib'); const crc = (() => { const t = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return buf => { let c = 0xffffffff; for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
  const chunk = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(64, 0); ihdr.writeUInt32BE(64, 4); ihdr[8] = 8; ihdr[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 64 }, (_, i) => [200 - i * 2, 60 + i, 90]).flat())]);
  fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(64).fill(row)))), chunk('IEND', Buffer.alloc(0))]));
  const snap = async (pg, name) => { if (shots) await pg.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); };
  async function run(label, vp, mobile) {
    const pg = await b.newPage({ viewport: vp }); pg.on('pageerror', e => errs.push(label + ' ' + e.message)); pg.on('console', m => m.type() === 'error' && !/status of 401/.test(m.text()) && errs.push(label + ' ' + m.text()));
    const nav = async (v, text) => { if (mobile) { if (['dash', 'gen', 'keys', 'users'].includes(v)) await pg.click('.bn button[data-v="' + v + '"]'); else await pg.evaluate(x => { location.hash = '#/' + x; }, v); } else await pg.click('button.nav[data-v="' + v + '"]'); await pg.waitForTimeout(450); };
    await pg.goto(base + '/'); await snap(pg, label + '-1-login');
    await pg.fill('input[type=password]', 'errada'); await pg.click('button:has-text("ENTRAR")'); await pg.waitForSelector('.errbox'); ok(label + ': senha errada mostra mensagem de erro bonita');
    await pg.click('button[aria-label="Mostrar ou ocultar senha"]'); assert.equal(await pg.getAttribute('input[autocomplete="current-password"]', 'type'), 'text'); ok(label + ': ícone mostra/oculta senha');
    await pg.fill('input[autocomplete="current-password"]', 'Senha-Teste-1'); await pg.click('button:has-text("ENTRAR")'); await pg.waitForSelector('.hero'); await pg.waitForSelector('.stat'); await pg.waitForTimeout(1100); await snap(pg, label + '-2-dashboard');
    const hero = await pg.textContent('.hero'); assert(/(Bom dia|Boa tarde|Boa noite), Jhônata! 👑/.test(hero) && /Bem-vindo de volta ao seu painel de desenvolvedor\./.test(hero) && /JHÔNATA — DESENVOLVEDOR/.test(hero)); ok(label + ': saudação e cargo');
    assert.equal(await pg.locator('.stat').count(), 6); assert(await pg.locator('svg.chart').count() === 1 && await pg.locator('svg.donut').count() === 1); ok(label + ': cartões, gráfico de barras e rosca');
    assert(!(await pg.content()).includes('Senha-Teste-1')); ok(label + ': senha não aparece na página');
    // ---- gerar
    await nav('gen'); await pg.click('.chip:has-text("7 dias")'); await pg.click('.chip:has-text("2 dispositivos")'); await pg.fill('input[placeholder="Nome que aparece no app"]', 'Fulano ' + label); await pg.setInputFiles('input[type=file]', png); await pg.waitForSelector('img.ava.xl'); await snap(pg, label + '-3-gerar');
    await pg.click('.genwrap button.btn.pri.lg'); await pg.waitForSelector('.keycard'); const code = await pg.textContent('.kcode span'); assert(/^JSEN(-[A-Z0-9]{4}){5}$/.test(code), 'codigo: ' + code); const meta = await pg.textContent('.keycard'); assert(/2 aparelhos/.test(meta) && /Temporária/.test(meta) && /7 dias/.test(meta) && /Fulano/.test(meta)); await snap(pg, label + '-4-key-gerada'); ok(label + ': KEY real gerada (7 dias, 2 aparelhos, com perfil)');
    // ---- um usuário ativa a KEY (como o app faria)
    const inst = 'inst_' + label + '_' + Math.random().toString(36).slice(2) + 'xxxx'; const rg = await (await fetch(base + '/api/app/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-install-id': inst }, body: '{"nickname":"app"}' })).json();
    const au = { 'content-type': 'application/json', 'x-install-id': inst, authorization: 'Bearer ' + rg.accountId + '.' + rg.secret }; const ac = await (await fetch(base + '/api/app/activate', { method: 'POST', headers: au, body: JSON.stringify({ key: code }) })).json(); assert.equal(ac.code, 'activated');
    await fetch(base + '/api/app/stats', { method: 'PUT', headers: au, body: JSON.stringify({ saved: 7, generations: 21, profiles: 2, favorites: 3, joinedAt: Date.now() - 5 * 86400000, activity: [{ day: '2026-12-21', n: 3 }, { day: '2026-12-22', n: 9 }] }) });
    // ---- central de KEYs
    await nav('keys'); await pg.waitForSelector('.tbl tbody tr'); assert(await pg.locator('.tbl tbody tr').count() >= 1); await snap(pg, label + '-5-keys'); ok(label + ': central de KEYs');
    await pg.fill('input[placeholder^="Buscar por final"]', 'zzzz'); await pg.waitForSelector('.empty'); await pg.fill('input[placeholder^="Buscar por final"]', code.slice(-4)); await pg.waitForSelector('.tbl tbody tr'); ok(label + ': pesquisa');
    await pg.selectOption('select[aria-label="Ordenar"]', 'old'); await pg.waitForTimeout(400); await pg.click('.chip:has-text("Ativas")'); await pg.waitForSelector('.tbl tbody tr'); ok(label + ': filtro e ordenação');
    await pg.click('.tbl tbody tr button:has-text("Detalhes")'); await pg.waitForSelector('.mbox .kv'); assert(/1 de 2/.test(await pg.textContent('.mbox'))); await snap(pg, label + '-6-detalhe'); await pg.keyboard.press('Escape'); ok(label + ': detalhes da KEY (aparelhos 1 de 2)');
    // ---- usuários
    await nav('users'); await pg.waitForSelector('.ucard'); const uc = pg.locator('.ucard:has-text("Fulano ' + label + '")'); assert.equal(await uc.count(), 1); assert.equal(await uc.locator('img.ava').count(), 1); await snap(pg, label + '-7-usuarios'); ok(label + ': cartão de perfil com foto');
    await uc.click(); await pg.waitForSelector('.mbox.wide .uhead'); await snap(pg, label + '-8-perfil');
    await pg.click('.tab:has-text("Aparelhos")'); await pg.waitForSelector('.dev'); assert(/1 de 2/.test(await pg.textContent('.mbox'))); await snap(pg, label + '-9-aparelhos'); await pg.click('.tab:has-text("Estatísticas")'); await pg.waitForSelector('.sgrid'); assert(/21/.test(await pg.textContent('.sgrid'))); await snap(pg, label + '-10-stats'); ok(label + ': aparelhos e estatísticas reais');
    await pg.click('.tab:has-text("Aparelhos")'); await pg.click('.dev button:has-text("Desvincular")'); await pg.click('.modal >> nth=1 >> button:has-text("Desvincular")'); await pg.waitForSelector('.dev.off'); ok(label + ': desvincular aparelho');
    await pg.click('.tab:has-text("Perfil")'); await pg.fill('.mbox input.in[maxlength="40"]', 'Nome Novo'); await pg.click('button:has-text("Salvar perfil")'); await pg.waitForFunction(() => /Nome Novo/.test(document.querySelector('.uhead h4').textContent)); ok(label + ': editar nome do perfil');
    await pg.keyboard.press('Escape');
    // ---- renovação
    await nav('renew'); await pg.waitForSelector('.pk'); await pg.click('.pk:has-text("Nome Novo")'); await pg.waitForSelector('.preview'); await snap(pg, label + '-11-renovar'); await pg.click('.chip:has-text("+15 dias")'); await pg.click('button:has-text("Revisar renovação")'); await pg.click('.modal button:has-text("Renovar agora")'); await pg.waitForSelector('.toast:has-text("Renovado")'); ok(label + ': renovação com confirmação');
    // ---- revogar
    await nav('keys'); await pg.waitForSelector('.tbl tbody tr'); await pg.click('.tbl tbody tr button[aria-label^="Ações da KEY"]'); await pg.click('.pop button:has-text("Revogar KEY")'); await pg.click('.modal button:has-text("Revogar")'); await pg.waitForSelector('.t-revoked'); ok(label + ': revogar pelo menu de ações');
    // ---- histórico
    await nav('hist'); await pg.waitForSelector('.ti'); assert(await pg.locator('.ti').count() >= 5); await snap(pg, label + '-12-historico'); await pg.click('.chip:has-text("Ações do admin")'); await pg.waitForSelector('.ti'); ok(label + ': histórico em linha do tempo');
    await nav('set'); await pg.waitForSelector('.card input[type=password]'); await snap(pg, label + '-13-config'); ok(label + ': configurações');
    const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ov <= 1, 'overflow ' + ov); ok(label + ': sem overflow horizontal');
    await nav('dash'); if (mobile) { await pg.evaluate(() => { document.querySelector('.bn button[data-v="more"]').click(); }); await pg.click('.modal button:has-text("Sair")'); } else await pg.click('button.nav[aria-label="Sair"]'); await pg.waitForSelector('.login'); ok(label + ': logout'); await pg.close();
  }
  await run('desktop', { width: 1366, height: 820 }, false); await run('mobile', { width: 390, height: 800 }, true);
  assert.deepEqual(errs, [], errs.join('|')); ok('sem erros de console');
  await b.close(); await A.stop(); fs.rmSync(dir, { recursive: true, force: true }); console.log(n + ' ok');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });

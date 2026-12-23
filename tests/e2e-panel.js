'use strict';
/* Teste de navegador real (Chrome headless) do painel. Requer playwright instalado globalmente; não faz parte do npm test. */
process.removeAllListeners('warning');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { createApp } = process.env.TARGET === 'worker' ? require('./worker-harness') : require('../server/index');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kme-')), A = createApp({ dataDir: dir, port: 0, quiet: true, adminPassword: 'Senha-Teste-1' }); const port = await A.start();
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] }), pg = await b.newPage({ viewport: { width: 390, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && !/401/.test(m.text()) && errs.push(m.text()));
  let n = 0; const ok = (x) => console.log('  ok  ' + x) || n++;
  await pg.goto('http://127.0.0.1:' + port + '/');
  await pg.fill('input[type=password]', 'errada'); await pg.click('button:has-text("ENTRAR")'); await pg.waitForSelector('.err:not(:empty)'); ok('senha errada mostra erro');
  await pg.fill('input[type=password]', 'Senha-Teste-1'); await pg.click('button:has-text("ENTRAR")'); await pg.waitForSelector('.hero');
  const hero = await pg.textContent('.hero'); assert(/Jhônata! 👑/.test(hero) && /DESENVOLVEDOR da JHÔNATA SENSI/.test(hero) && /Administração de Keys/.test(hero)); ok('boas-vindas do painel');
  await pg.waitForSelector('.card.st'); assert.equal(await pg.locator('.card.st').count(), 7); ok('7 cards do dashboard');
  assert(!(await pg.content()).includes('Senha-Teste-1')); ok('senha não aparece na página');
  await pg.click('button.nav[aria-label="Gerar KEYs"]'); await pg.click('.chip:has-text("Permanente")'); await pg.fill('input[type=number] >> nth=1', '3'); await pg.click('button.pri:has-text("GERAR KEY")');
  await pg.waitForSelector('.keyline'); assert.equal(await pg.locator('.keyline').count(), 3); const code = await pg.textContent('.keyline b'); assert(/^JSEN-/.test(code)); ok('gerou 3 KEYs permanentes: ' + code.slice(0, 9) + '…');
  await pg.click('button.nav[aria-label="KEYs"]'); await pg.waitForTimeout(800); await pg.waitForSelector('.tbl'); assert.equal(await pg.locator('.tbl tbody tr').count(), 3); ok('lista de KEYs');
  await pg.click('.tbl tbody tr >> nth=0 >> button:has-text("Revogar")'); await pg.click('.modal button:has-text("Revogar")'); await pg.waitForSelector('.t-revoked'); ok('revogar pelo painel');
  await pg.click('button.nav[aria-label="Histórico"]'); await pg.waitForSelector('.tbl'); ok('histórico');
  const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ov <= 1, 'overflow ' + ov); ok('sem overflow horizontal em 390px');
  await pg.click('button.nav[aria-label="Sair"]'); await pg.waitForSelector('.login'); ok('logout');
  assert.deepEqual(errs, [], errs.join('|')); ok('sem erros de console');
  await b.close(); await A.stop(); fs.rmSync(dir, { recursive: true, force: true }); console.log(n + ' ok');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });

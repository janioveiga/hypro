// Isolated demo profile. Uses the last card to catch stale page scroll offsets.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  try {
    for (const [width, height] of [
      [360, 640],
      [768, 1024],
      [1280, 800],
    ]) {
      const p = await b.newPage({
        viewport: { width, height },
        isMobile: width < 1000,
        hasTouch: width < 1000,
        serviceWorkers: 'block',
      });
      p.setDefaultTimeout(60000);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto('http://127.0.0.1:' + process.argv[2]);
      const button = (name) => p.getByRole('button', { name, exact: true });
      await button('Explorar o treino de exemplo').click();
      await button('Iniciar treino').click();
      await p.locator('.workout-session-bar').waitFor();
      const start = p.locator('.exercise-row button:enabled').last();
      await start.waitFor();
      await start.scrollIntoViewIfNeeded();
      await start.evaluate((b) => {
        b.click();
        b.click();
      });
      await p.locator('.exercise-runner').waitFor();
      async function visible(label, el) {
        await el.waitFor();
        await p.waitForTimeout(950);
        const box = await el.boundingBox();
        const center = await el.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return e.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          );
        });
        console.log(width, label, Math.round(box.y), 'unobstructed', center);
        assert(center && box.y >= 0 && box.y + box.height <= height, label);
      }
      await visible('opened', p.locator('.exercise-runner h2').first());
      await button('Iniciar série').click();
      await button('Finalizar série e iniciar descanso').click();
      await p.locator('#set-carga').fill('33');
      await button('Encerrar exercício').click();
      await visible('confirm', button('Salvar série e encerrar'));
      await button('Salvar série e encerrar').click();
      await visible('back', button('Retomar exercício'));
      await p.reload();
      await button('Retomar exercício').waitFor();
      await button('Retomar exercício').click();
      await p.locator('.exercise-runner').waitFor();
      await p
        .locator('[data-set-slot]')
        .first()
        .getByText(/33 quilos/)
        .waitFor();
      await button('Encerrar exercício').click();
      await button('Retomar exercício').waitFor();
      await button('Protocolo').click();
      const waitForDownload = p.waitForEvent('download');
      await button('Exportar dicionário de dados').click();
      const download = await waitForDownload;
      const dictionary = JSON.parse(
        readFileSync(await download.path(), 'utf8'),
      );
      const release = require('../src/releases.json')[0];
      assert.equal(dictionary.versao_app, release.version);
      assert.equal(dictionary.revisao, release.code);
      assert.equal(dictionary.campos['data.set_logs[].carga_kg'].unidade, 'kg');
      assert.deepEqual(errors, []);
      console.log(
        'PASS',
        width,
        'reload, resume, preserved set, protocol dictionary',
      );
      await p.context().close();
    }
  } finally {
    await b.close();
  }
})();

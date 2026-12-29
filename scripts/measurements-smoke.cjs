// Uses an isolated Chromium profile. Exercises the same stored data after
// shutting down and launching a second browser process.
const { chromium } = require('playwright');
const { mkdtempSync, rmSync } = require('node:fs');
const assert = require('node:assert/strict');
const folder = mkdtempSync('./.test-gymbay-browser-');
const url = 'http://127.0.0.1:' + process.argv[2];
const errors = [];
let ctx;
async function launch() {
  ctx = await chromium.launchPersistentContext(folder, {
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    locale: 'pt-BR',
    isMobile: true,
    serviceWorkers: 'block',
  });
  const page = ctx.pages()[0];
  page.setDefaultTimeout(45000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  return page;
}
const button = (p, name) =>
  p.getByRole('button', { name, exact: true }).first();
async function measures(p) {
  await button(p, 'Métricas').click();
  await button(p, 'Medidas corporais').click();
  await p.locator('.body-fields input').first().waitFor();
  return p.locator('.body-fields input');
}
(async () => {
  try {
    let p = await launch();
    await button(p, 'Explorar o treino de exemplo').click();
    const values = [
      '61,5',
      '72,25',
      '88',
      '96',
      '31',
      '31,5',
      '53',
      '54',
      '37',
      '37,25',
    ];
    const inputs = await measures(p);
    assert.equal(await inputs.count(), values.length);
    for (const [i, value] of values.entries()) await inputs.nth(i).fill(value);
    await p.locator('.body-panel button[type=submit]').click();
    await p.getByText('Medidas salvas', { exact: true }).waitFor();
    const day = p.locator('.body-panel input[type=date]');
    const today = await day.inputValue();
    const earlier = new Date(Date.parse(today) - 86400000)
      .toISOString()
      .slice(0, 10);
    await day.fill(earlier);
    await inputs.first().fill('61');
    await p.locator('.body-panel button[type=submit]').click();
    await p.getByText('Medidas salvas', { exact: true }).waitFor();
    await ctx.close();
    p = await launch();
    const again = await measures(p);
    const stored = await again.evaluateAll((list) =>
      list.map((el) => el.value),
    );
    assert.deepEqual(stored, values);
    await p
      .locator('.measurement-progress')
      .getByText(/\+0,5 kg/)
      .waitFor();
    console.log(
      'PASS 10 measurements after browser restart, historical comparison',
    );
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [360, 780],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1024, 768],
      [1280, 800],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(320);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert(overflow <= 0, 'page overflow ' + width + ' by ' + overflow);
      if (process.env.QA_OUTPUT && [390, 1280].includes(width))
        await p.screenshot({
          path: process.env.QA_OUTPUT + '/measure' + width + '.png',
          fullPage: width >= 768,
          animations: 'disabled',
        });
    }
    if (process.env.QA_OUTPUT) {
      await p.setViewportSize({ width: 390, height: 844 });
      await p.locator('.measurement-progress').scrollIntoViewIfNeeded();
      await p.waitForTimeout(500);
      await p.screenshot({
        path: process.env.QA_OUTPUT + '/progress390.png',
        animations: 'disabled',
      });
    }
    await p.locator('.appbar .library-shortcut').click();
    await p.locator('.library-page').waitFor();
    if (process.env.QA_OUTPUT) {
      await p.setViewportSize({ width: 390, height: 844 });
      await p.waitForTimeout(600);
      await p.screenshot({
        path: process.env.QA_OUTPUT + '/library258.png',
        animations: 'disabled',
      });
    }
    await button(p, 'Voltar à página anterior').click();
    await again.first().waitFor();
    assert.deepEqual(
      await again.evaluateAll((list) => list.map((el) => el.value)),
      values,
    );
    assert.deepEqual(errors, []);
    console.log('PASS viewport sweep and library return');
  } finally {
    await ctx?.close();
    rmSync(folder, { recursive: true, force: true });
  }
})();

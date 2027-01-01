// Local, isolated demo profile. Pass a port of a built preview.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(35000);
    const button = (name) =>
      p.getByRole('button', { name, exact: typeof name === 'string' }).first();
    await p.goto('http://localhost:' + process.argv[2]);
    await button('Explorar o treino de exemplo').click();
    await button('Iniciar treino').click();
    await p.locator('.workout-session-bar').waitFor();
    await p.locator('.exercise-row button:enabled').first().click();
    const name = await p.locator('.exercise-runner h2').first().innerText();
    await button(/^Série 1 /).click();
    await button('Registrar série sem cronômetro').click();
    await p.locator('#set-carga').fill('32.5');
    await p.locator('#set-reps').fill('9');
    const shortcut = p.locator('.appbar .library-shortcut');
    await shortcut.click();
    await p
      .locator('main[data-view=biblioteca] .library-card')
      .first()
      .waitFor();
    assert.equal(await p.locator('#set-carga').isVisible(), false);
    await button('Voltar à página anterior').click();
    await p.locator('#set-carga').waitFor();
    assert.equal(await p.locator('#set-carga').inputValue(), '32.5');
    assert.equal(await p.locator('#set-reps').inputValue(), '9');
    await button('Salvar Série 1').click();
    await p.locator('#set-carga').waitFor({ state: 'hidden' });
    await p.reload();
    await button('Treinos').click();
    await p.locator('.library-entry button').click();
    const search = p.getByRole('searchbox', { name: 'Buscar exercício' });
    await search.fill(name);
    const rows = p.locator('.library-card');
    await rows.first().click();
    const log = p.locator('.library-log');
    await log.getByText('32,5 kg · 9 repetições', { exact: true }).waitFor();
    assert.match(
      await log.locator('output').innerText(),
      /32,5 kg · 9 repetições/,
    );
    console.log('saved and reopened', name);
    await button('Voltar à lista').click();
    assert.equal(await search.inputValue(), name);
    await button('Limpar').click();
    assert.equal(await rows.count(), 48);
    for (const [w, h] of [
      [320, 568],
      [568, 320],
      [360, 780],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1024, 768],
      [1280, 800],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        'page overflow ' + w,
      );
      assert((await shortcut.boundingBox()).width >= 48);
      assert.equal(
        await p
          .locator('.library-scroll:visible')
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
        true,
        'overflow ' + w,
      );
    }
    for (const [field, value] of [
      ['Músculo principal', 'Peitoral'],
      ['Equipamento', 'Barra'],
    ]) {
      await p.getByRole('combobox', { name: field }).click();
      await p.getByRole('option', { name: value, exact: true }).click();
    }
    await search.fill('supino');
    assert((await rows.count()) >= 1);
    assert(
      (await rows.allInnerTexts()).every((t) => t.includes('Peitoral · Barra')),
    );
    await rows.first().click();
    await p.locator('.library-detail summary').click();
    await p.locator('.library-detail details[open]').waitFor();
    await button('Voltar à página anterior').click();
    await p.locator('.history-tab:visible').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS library');
  } finally {
    await b.close();
  }
})();

// Run against a local build. Each browser context starts with an empty profile.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  const errors = [];
  const click = (page, name) =>
    page.getByRole('button', { name, exact: true }).click();
  async function demo() {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: 'pt-BR',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(45000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + process.argv[2]);
    await click(page, 'Explorar o treino de exemplo');
    await page.locator('.exercise-row').first().waitFor();
    return page;
  }
  async function measurement(page) {
    await click(page, 'Métricas');
    await click(page, 'Medidas corporais');
    return page.locator('[name=braco_direito_cm]');
  }
  try {
    const source = await demo();
    await (await measurement(source)).fill('32,75');
    await source.locator('.body-panel button[type=submit]').click();
    await source.getByText('Medidas salvas', { exact: true }).waitFor();
    await click(source, 'Configurações do GymBay');
    const [downloaded] = await Promise.all([
      source.waitForEvent('download'),
      click(source, 'Exportar dicionário de dados'),
    ]);
    const release = require('../src/releases.json')[0];
    assert.equal(downloaded.suggestedFilename(), `GymBay-${release.version}-dicionario.json`);
    const dictionary = JSON.parse(readFileSync(await downloaded.path(), 'utf8'));
    assert.equal(dictionary.versao_app, release.version);
    assert.equal(dictionary.revisao, release.code);
    assert(!JSON.stringify(dictionary).includes('32.75'));
    assert.equal(dictionary.campos['data.daily_checkins[].braco_direito_cm'].tipo,'number');
    console.log('PASS standalone dictionary',release.version,Object.keys(dictionary.campos).length);
    for (const full of [true, false]) {
      await click(
        source,
        full ? 'Exportar todos os dados' : 'Exportar últimos 20 dias',
      );
      const download = source.waitForEvent('download');
      await click(source, 'Confirmar exportação');
      const path = await (await download).path();
      const file = JSON.parse(readFileSync(path, 'utf8'));
      const row = file.data.daily_checkins.find(
        (r) => r.braco_direito_cm === 32.75,
      );
      assert(row);
      assert.equal(row.braco_esquerdo_cm, null);
      const field =
        file.dicionario.campos['data.daily_checkins[].braco_esquerdo_cm'];
      assert.equal(field.tipo, 'number');
      assert.equal(field.unidade, 'cm');
      assert.equal(field.referencia, 'data.daily_checkins[].date');
      assert.equal(Object.hasOwn(file, 'settings'), full);
      const dest = await demo();
      await click(dest, 'Configurações do GymBay');
      await dest.locator('#settings-backup-import').setInputFiles({
        name: 'teste.json',
        mimeType: 'application/json',
        buffer: readFileSync(path),
      });
      await click(dest, 'Mesclar registros');
      await dest
        .getByText(/Registros mesclados com o histórico/)
        .first()
        .waitFor();
      await dest.reload();
      assert.equal(await (await measurement(dest)).inputValue(), '32,75');
      console.log(
        'PASS',
        file.scope,
        'download, typed null, new profile, merge and reload',
      );
      await dest.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();

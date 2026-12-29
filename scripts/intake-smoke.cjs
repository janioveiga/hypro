// Start with an empty account. Only fictitious values ever leave the browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { version } = require('../src/releases.json')[0];
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  try {
    for (const [width, height, mode] of [
      [360, 740, 'Sem assistente'],
      [768, 1024, 'Com assistente'],
      [1280, 800, 'Sem assistente'],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: width < 1000,
        hasTouch: width < 1000,
        locale: 'pt-BR',
        serviceWorkers: 'block',
      });
      p.setDefaultTimeout(55000);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      const click = (name) =>
        p.getByRole('button', { name, exact: true }).click();
      const panel = p.getByText('Medidas corporais (opcional)', {
        exact: true,
      });
      const start = async () => {
        await p.getByText(mode, { exact: true }).click();
        await panel.click();
        await p.locator('[name=cintura_cm]').waitFor();
      };
      const field = (name) => p.locator('[name=' + name + ']');
      await p.goto('http://127.0.0.1:' + process.argv[2]);
      await start();
      await p.getByLabel('Idade em anos').fill('25');
      await p.getByLabel('Peso em quilogramas').fill('60');
      await field('cintura_cm').fill('72,25');
      await field('braco_direito_cm').fill('29.5');
      await field('torax_cm').fill('88');
      await panel.evaluate((el) =>
        el.scrollIntoView({ block: 'start', behavior: 'instant' }),
      );
      await p.waitForTimeout(600);
      assert.equal(await p.locator('.body-fields input').count(), 10);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      if (process.env.GYMBAY_SHOTS)
        await p.screenshot({
          path:
            process.env.GYMBAY_SHOTS +
            '/GymBay-' +
            version +
            '-medidas-' +
            width +
            '.png',
          animations: 'disabled',
        });
      await click('Continuar');
      await click('Continuar');
      await p
        .getByText('Primeiro plano com agente externo', { exact: true })
        .click();
      const file = p.waitForEvent('download');
      await click('Salvar e exportar anamnese');
      const data = JSON.parse(readFileSync(await (await file).path(), 'utf8'));
      const m = data.perfil_usuario.medidas_iniciais;
      assert.equal(m.peso_jejum_kg, null);
      assert.equal(m.braco_direito_cm, 29.5);
      assert.equal(m.cintura_cm, 72.25);
      assert.equal(m.torax_cm, 88);
      assert.equal(data.perfil_usuario.peso_inicial_kg, 60);
      assert.equal(data.perfil_usuario.nome, undefined);
      assert.equal(
        data.dicionario.campos[
          'perfil_usuario.medidas_iniciais.braco_esquerdo_cm'
        ].tipo,
        'number',
      );
      await p.reload();
      await start();
      assert.equal(await field('cintura_cm').inputValue(), '72,25');
      assert.equal(await field('braco_direito_cm').inputValue(), '29,5');
      assert.equal(await field('peso_jejum_kg').inputValue(), '');
      assert.deepEqual(errors, []);
      console.log('PASS', width, mode, 'download, nulls, types, reload');
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Chromium only. Builds a local synthetic account and never contacts a provider.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  const page = await browser.newPage({
    viewport: { width: 360, height: 780 },
    locale: 'pt-BR',
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const toggle = (name) => page.getByRole('switch', { name, exact: true });
  const shot = async (name) => {
    await page.waitForTimeout(550);
    if (process.env.GYMBAY_SHOTS)
      await page.screenshot({
        path: process.env.GYMBAY_SHOTS + '/' + name + '.png',
        animations: 'disabled',
      });
  };
  const fits = async () => {
    const result = await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    );
    assert(result, 'Horizontal page overflow');
  };
  try {
    await page.goto('http://127.0.0.1:' + process.argv[2]);
    await page.getByText('Sem assistente', { exact: true }).click();
    await page.getByLabel('Idade em anos').fill('25');
    await button('Continuar').click();
    await button('Continuar').click();
    await button('Montar meu treino').click();
    const monday = page
      .locator('summary')
      .filter({ hasText: 'Segunda-feira' })
      .first();
    await monday.waitFor();
    if (!(await monday.evaluate((el) => el.parentElement.open)))
      await monday.click();
    await button('Adicionar treino').first().click();
    await page
      .getByRole('combobox', { name: /Adicionar exercício/ })
      .first()
      .click();
    await page.getByRole('option', { name: /Flexão de Braços/ }).click();
    await button('Personalizar séries').click();
    const row = page
      .locator('.series-target')
      .filter({ hasText: 'Série 2' })
      .first();
    await row.locator('summary').click();
    await row.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Drop set' }).click();
    await row.getByLabel('Carga (kg)').fill('18');
    await row.getByLabel('Repetições', { exact: true }).fill('15');
    await row.getByLabel('Descanso (s)').fill('75');
    await row.evaluate((el) =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await shot('series');
    await fits();
    console.log('PASS create customized series');
    await button('Salvar plano').click();
    await button('Configurações do GymBay').click();
    await page.getByText('Monitoramento', { exact: true }).click();
    await toggle('Água').click();
    await toggle('Tempo real de cardio').click();
    await toggle('Água').evaluate((el) =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await shot('monitoramento');
    await button('Fechar configurações').click();
    await page.reload();
    await button('Métricas').waitFor();
    assert.equal(await button('Ver meta de água').count(), 0);
    await button('Ver meta de proteína').waitFor();
    await button('Métricas').click();
    await page.getByText('Escolher indicadores', { exact: true }).waitFor();
    assert.equal(
      await page.getByRole('region', { name: 'Tempo real de cardio' }).count(),
      0,
    );
    await page.getByRole('region', { name: 'Treinos concluídos' }).waitFor();
    for (const [width, height] of [
      [320, 650],
      [360, 780],
      [780, 360],
      [768, 1024],
      [1024, 768],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      await fits();
      await button('Medidas corporais').waitFor();
    }
    console.log('PASS visibility after restart and six viewport sizes');
    await button('Configurações do GymBay').click();
    await button('Exportar todos os dados').click();
    const download = page.waitForEvent('download');
    await button('Confirmar exportação').click();
    const file = JSON.parse(
      readFileSync(await (await download).path(), 'utf8'),
    );
    assert.equal(file.settings.monitoring.waterToday, false);
    const plan = JSON.parse(
      file.data.plan_versions.find((v) => v.is_active).plan_json,
    );
    const sets =
      plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0]
        .exercicios[0].series_personalizadas;
    assert.equal(sets[1].tipo_serie, 'drop_set');
    assert.equal(sets[1].reps_alvo, 15);
    assert.equal(sets[1].descanso_seg, 75);
    assert.equal(sets[1].carga_alvo_kg, 18);
    assert.equal(sets[0].carga_alvo_kg, null);
    assert.deepEqual(errors, []);
    console.log('PASS saved plan, typed targets and monitoring preferences');
  } catch (e) {
    await shot('error');
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

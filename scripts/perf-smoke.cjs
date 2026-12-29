// Run against a local production preview with Playwright installed in the test environment.
// Only the fresh, temporary browser context receives synthetic records.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const port = Number(process.argv[2] || 4173);
const count = Number(process.argv[3] || 365);
const rounds = Number(process.argv[4] || 3);
const rate = Number(process.env.CPU_RATE || 1);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate });
    await page.goto('http://localhost:' + port);
    await page.getByText('Explorar o treino de exemplo').click();
    await page.locator('.gb-focus').waitFor();
    await page.evaluate(async (n) => {
      const dbs = await indexedDB.databases();
      const db = await new Promise((ok, fail) => {
        const r = indexedDB.open(
          dbs.find((x) => x.name.includes('hypro')).name,
        );
        r.onsuccess = () => ok(r.result);
        r.onerror = fail;
      });
      await new Promise((ok, fail) => {
        const tx = db.transaction('hypro_state', 'readwrite'),
          store = tx.objectStore('hypro_state'),
          r = store.get('snapshot_v1');
        tx.oncomplete = ok;
        tx.onabort = fail;
        r.onsuccess = () => {
          const snapshot = r.result;
          snapshot.cardio_logs = Array.from({ length: n }, (_, i) => {
            const date = new Date(Date.now() - 86400000 * i)
              .toISOString()
              .slice(0, 10);
            return {
              id: 'sample-' + i,
              date,
              is_alternativo: true,
              modalidade: 'Bicicleta ergométrica',
              intensidade: 'moderada',
              impacto: 'baixo',
              relacao_treino: 'antes',
              duracao_meta_min: 30,
              duracao_real_seg: 1800,
              tempo_prolongado_seg: 0,
              started_at: date + 'T12:00:00Z',
              finished_at: date + 'T12:30:00Z',
            };
          });
          store.put(snapshot, 'snapshot_v1');
        };
      });
      db.close();
    }, count);
    await page.reload();
    await page.locator('.gb-focus').waitFor();
    const startup = await page.evaluate(() => Math.round(performance.now()));
    const results = { startup, count, rate };
    for (let i = 0; i < rounds; i++) {
      for (const tab of ['Treinos', 'Métricas', 'Hoje']) {
        const duration = await page.evaluate(async (tab) => {
          const button = document.querySelector(
            'nav button[aria-label="' + tab + '"]',
          );
          const target = {
            Treinos: '.history-tab',
            Métricas: '.metrics-grid',
            Hoje: '.gb-focus',
          }[tab];
          const start = performance.now();
          button.click();
          do {
            await new Promise((resolve) => requestAnimationFrame(resolve));
            if (performance.now() - start > 20000)
              throw Error('Timeout ' + tab);
          } while (!document.querySelector(target));
          await new Promise((resolve) => requestAnimationFrame(resolve));
          return Math.round(performance.now() - start);
        }, tab);
        (results[tab] ??= []).push(duration);
        await page.waitForTimeout(450);
        if (tab === 'Treinos')
          assert.equal(
            await page.locator('[aria-label="Editar cardio"]').count(),
            count,
          );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(results));
  } finally {
    await browser.close();
  }
})();

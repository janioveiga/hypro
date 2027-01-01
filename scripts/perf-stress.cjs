// node scripts/perf-stress.cjs <local preview port> [cycles]
// A fresh temporary browser profile, independent of the user's local databases.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const port = Number(process.argv[2] || 4173);
const cycles = Number(process.argv[3] || 50);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const client = await page.context().newCDPSession(page);
    await page.goto('http://localhost:' + port);
    await page.getByText('Explorar o treino de exemplo').click();
    await page.locator('.exercise-list').waitFor();
    const sample = async () => {
      await client.send('HeapProfiler.collectGarbage');
      const { usedSize } = await client.send('Runtime.getHeapUsage');
      const { nodes, jsEventListeners } = await client.send(
        'Memory.getDOMCounters',
      );
      return {
        heapMB: Math.round(usedSize / 1e5) / 10,
        nodes,
        jsEventListeners,
      };
    };
    const measures = [];
    for (let i = 1; i <= cycles; i++) {
      await page.evaluate(async () => {
        const go = async (button, selector) => {
          if (!button) throw Error('Controle ausente ' + selector);
          button.click();
          const start = performance.now();
          while (!document.querySelector(selector)) {
            if (performance.now() - start > 10000)
              throw Error('Timeout ' + selector);
            await new Promise(requestAnimationFrame);
          }
        };
        const tab = (name, selector) =>
          go(
            document.querySelector('nav button[aria-label="' + name + '"]'),
            selector,
          );
        await tab('Métricas', '.metrics-grid');
        await tab('Hoje', '.exercise-list');
        const startCta = document.querySelector('.session-cta');
        if (startCta && /Iniciar treino/i.test(startCta.textContent || '')) {
          await go(startCta, '.workout-session-bar');
        }
        await go(
          document.querySelector('.exercise-row button:enabled'),
          '.exercise-runner',
        );
        await go(
          document.querySelector(
            '[aria-label="Voltar para lista de exercícios"]',
          ),
          '.exercise-list',
        );
      });
      if (i === 5 || i === Math.floor(cycles / 2) || i === cycles) {
        await page.waitForTimeout(700);
        measures.push({ i, ...(await sample()) });
      }
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.locator('.exercise-runner,.drag-copy').count(), 0);
    console.log({
      tabSwitches: cycles * 2,
      exerciseCycles: cycles,
      measures,
      errors,
    });
  } finally {
    await browser.close();
  }
})();

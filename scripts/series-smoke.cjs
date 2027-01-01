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
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(
      (level) =>
        localStorage.setItem(
          'gymbay.appearance.v1',
          JSON.stringify({ movement: level, color: 'Azul', mode: 'Claro' }),
        ),
      process.argv[3] || 'Máximo',
    );
    if (process.argv.includes('--reduced'))
      await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.goto('http://localhost:' + process.argv[2]);
    await p.getByText('Explorar o treino de exemplo').click();
    await p.getByRole('button', { name: 'Iniciar treino', exact: true }).click();
    await p.locator('.workout-session-bar').waitFor();
    await p.locator('.exercise-row button:enabled').first().click();
    const rows = p.locator('[data-set-slot]');
    await rows.first().waitFor();
    await p.waitForTimeout(600);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Performance.enable');
    async function metrics() {
      const { metrics } = await cdp.send('Performance.getMetrics');
      return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
    }
    const before = await metrics();
    const result = await p.evaluate(async () => {
      const all = Array.from(document.querySelectorAll('[data-set-slot]'));
      const frames = [];
      if (all.length < 2) throw Error('at least two sets required');

      let active = 0;
      for (let i = 0; i < 12; i++) {
        active = (i + 1) % all.length;
        const el = all[active];
        el.click();
        for (let j = 0; j < 3; j++) {
          await new Promise(requestAnimationFrame);
          if (el.getAttribute('aria-pressed') !== 'true')
            throw Error('wrong selection');
          frames.push([
            getComputedStyle(el).backgroundColor,
            el.querySelectorAll('.gb-slide').length,
          ]);
        }
      }
      return [
        all.length,
        frames.filter(([c]) => c === 'rgba(0, 0, 0, 0)').length,
        frames.filter(([, n]) => n).length,
        frames.length,
      ];
    });
    const after = await metrics();
    const [sets, transparent, markers, frames] = result;
    console.log(
      JSON.stringify({
        port: process.argv[2],
        mode: process.argv[3],
        reduced: process.argv.includes('--reduced'),
        sets,
        transparent,
        markers,
        frames,
        layouts: after.LayoutCount - before.LayoutCount,
        recalc: after.RecalcStyleCount - before.RecalcStyleCount,
        scriptMs: Math.round(
          1000 * (after.ScriptDuration - before.ScriptDuration),
        ),
      }),
    );
    if (!process.argv.includes('--baseline')) {
      assert.equal(result[1], 0);
      assert.equal(result[2], 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

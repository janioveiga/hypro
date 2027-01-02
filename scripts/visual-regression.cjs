#!/usr/bin/env node
/**
 * GymBay 3.22 (T5) — Deterministic visual regression checker.
 *
 * Zero external image dependencies: decodes 8-bit non-interlaced RGB/RGBA PNGs
 * (filter types 0-4) and writes diff PNGs using Node's built-in `node:zlib`.
 *
 * Tolerances (documented):
 *   - MAX_CHANNEL_DELTA = 4       (absorbs minor font/subpixel AA jitter)
 *   - MAX_DIFF_RATIO    = 0.0015  (0.15% max pixels exceeding channel delta)
 *
 * Usage:
 *   NODE_PATH="$PWD/.superpowers/browser/node_modules" \
 *   CHROMIUM_PATH=/usr/bin/google-chrome \
 *   node scripts/visual-regression.cjs [--update-baseline] [--baseline-dir=PATH] [--diff-dir=PATH]
 *
 * SAFETY: Default mode ONLY compares against baseline and NEVER updates it.
 * Pass --update-baseline explicitly when intentionally refreshing references.
 */
const assert = require('node:assert/strict');
const { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('playwright');
const { preview } = require('vite');

const MAX_CHANNEL_DELTA = 4;
const MAX_DIFF_RATIO = 0.0015;
const FROZEN_DATE_ISO = '2027-01-11T12:00:00Z';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  assert(buf.length >= 33 && buf.subarray(0, 8).equals(PNG_SIGNATURE), 'PNG inválido');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatParts = [];

  while (offset < buf.length) {
    assert(offset + 12 <= buf.length, 'Chunk PNG truncado');
    const length = buf.readUInt32BE(offset);
    assert(offset + 12 + length <= buf.length, 'Tamanho de chunk PNG fora dos limites');
    const typeBuf = buf.subarray(offset + 4, offset + 8);
    const type = typeBuf.toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = buf.readUInt32BE(offset + 8 + length);
    const actualCrc = crc32(Buffer.concat([typeBuf, data]));
    assert.equal(actualCrc, expectedCrc, `CRC32 inválido no chunk PNG ${type}`);
    offset += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  assert.equal(bitDepth, 8, `Bit depth não suportado: ${bitDepth}`);
  assert.equal(interlace, 0, 'PNG entrelaçado não suportado');
  assert(colorType === 2 || colorType === 6, `Color type não suportado: ${colorType}`);

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  assert.equal(raw.length, height * (stride + 1), 'Tamanho de scanline PNG inconsistente');

  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outStart = y * stride;
    const prevStart = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[rowStart + x];
      const a = x >= bpp ? pixels[outStart + x - bpp] : 0;
      const b = y > 0 ? pixels[prevStart + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[prevStart + x - bpp] : 0;
      let val;
      switch (filter) {
        case 0:
          val = byte;
          break;
        case 1:
          val = (byte + a) & 0xff;
          break;
        case 2:
          val = (byte + b) & 0xff;
          break;
        case 3:
          val = (byte + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          val = (byte + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Filtro PNG não suportado: ${filter}`);
      }
      pixels[outStart + x] = val;
    }
  }

  if (colorType === 6) return { width, height, rgba: pixels };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
    rgba[j] = pixels[i];
    rgba[j + 1] = pixels[i + 1];
    rgba[j + 2] = pixels[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, rgba };
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // None filter
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1
    );
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([PNG_SIGNATURE, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function compareImages(baselinePng, actualPng) {
  const base = decodePng(baselinePng);
  const actual = decodePng(actualPng);
  if (base.width !== actual.width || base.height !== actual.height) {
    return {
      ok: false,
      reason: `dimensões diferentes (${base.width}x${base.height} vs ${actual.width}x${actual.height})`,
      diffPixels: base.width * base.height,
      totalPixels: base.width * base.height,
      diffRatio: 1,
      maxChannelDelta: 255,
      diffPng: null,
    };
  }

  const totalPixels = base.width * base.height;
  const diffRgba = new Uint8Array(totalPixels * 4);
  let diffPixels = 0;
  let maxDelta = 0;

  for (let p = 0; p < totalPixels; p++) {
    const i = p * 4;
    const dr = Math.abs(base.rgba[i] - actual.rgba[i]);
    const dg = Math.abs(base.rgba[i + 1] - actual.rgba[i + 1]);
    const db = Math.abs(base.rgba[i + 2] - actual.rgba[i + 2]);
    const da = Math.abs(base.rgba[i + 3] - actual.rgba[i + 3]);
    const delta = Math.max(dr, dg, db, da);
    if (delta > maxDelta) maxDelta = delta;

    if (delta > MAX_CHANNEL_DELTA) {
      diffPixels++;
      diffRgba[i] = 255;
      diffRgba[i + 1] = 0;
      diffRgba[i + 2] = 170;
      diffRgba[i + 3] = 255;
    } else {
      // Muted grayscale context for unchanged regions
      const gray = Math.round((actual.rgba[i] + actual.rgba[i + 1] + actual.rgba[i + 2]) / 3);
      diffRgba[i] = Math.round(gray * 0.45 + 140);
      diffRgba[i + 1] = Math.round(gray * 0.45 + 140);
      diffRgba[i + 2] = Math.round(gray * 0.45 + 140);
      diffRgba[i + 3] = 255;
    }
  }

  const diffRatio = diffPixels / Math.max(1, totalPixels);
  const ok = diffRatio <= MAX_DIFF_RATIO;
  return {
    ok,
    reason: ok ? null : `diffRatio ${(diffRatio * 100).toFixed(3)}% > ${(MAX_DIFF_RATIO * 100).toFixed(3)}%`,
    diffPixels,
    totalPixels,
    diffRatio,
    maxChannelDelta: maxDelta,
    diffPng: ok ? null : encodePng(base.width, base.height, diffRgba),
  };
}

const CAPTURES = [
  { name: 'hoje-360', width: 360, height: 800, mode: 'Claro', nav: 'Hoje' },
  { name: 'hoje-1366', width: 1366, height: 768, mode: 'Claro', nav: 'Hoje' },
  { name: 'metricas-360', width: 360, height: 800, mode: 'Claro', nav: 'Métricas' },
  { name: 'series-360', width: 360, height: 800, mode: 'Claro', nav: 'Séries' },
  { name: 'historico-360', width: 360, height: 800, mode: 'Claro', nav: 'Treinos' },
  { name: 'protocolo-360', width: 360, height: 800, mode: 'Claro', nav: 'Protocolo' },
  { name: 'hoje-390-dark', width: 390, height: 844, mode: 'Escuro', nav: 'Hoje' },
];

function parseArgs(argv) {
  let updateBaseline = false;
  let baselineDir = resolve('.superpowers/visual-baseline');
  let diffDir = resolve('.superpowers/visual-diff');
  for (const arg of argv) {
    if (arg === '--update-baseline') updateBaseline = true;
    else if (arg.startsWith('--baseline-dir=')) baselineDir = resolve(arg.slice('--baseline-dir='.length));
    else if (arg.startsWith('--diff-dir=')) diffDir = resolve(arg.slice('--diff-dir='.length));
    else throw new Error(`Argumento desconhecido: ${arg}`);
  }
  return { updateBaseline, baselineDir, diffDir };
}

async function run() {
  const { updateBaseline, baselineDir, diffDir } = parseArgs(process.argv.slice(2));
  assert(existsSync(resolve('dist/index.html')), 'dist/index.html ausente. Execute npm run build antes.');

  if (updateBaseline) {
    mkdirSync(baselineDir, { recursive: true });
  } else if (existsSync(diffDir)) {
    rmSync(diffDir, { recursive: true, force: true });
  }

  const server = await preview({
    preview: { host: '127.0.0.1', port: 0, strictPort: false },
    logLevel: 'silent',
  });
  const url = server.resolvedUrls.local[0];
  let browser;
  const report = [];
  let failed = false;

  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || process.env.CHROMIUM || '/usr/bin/google-chrome',
      args: ['--disable-webgl'],
    });

    for (const c of CAPTURES) {
      const context = await browser.newContext({
        viewport: { width: c.width, height: c.height },
        deviceScaleFactor: 1,
        timezoneId: 'UTC',
        locale: 'pt-BR',
        serviceWorkers: 'block',
        reducedMotion: 'reduce',
      });
      await context.addInitScript(
        ({ iso, mode }) => {
          const fixedMs = Date.parse(iso);
          const RealDate = Date;
          // App code constructs Dates with `new Date(...)` or `Date.now()`.
          class FrozenDate extends RealDate {
            constructor(...args) {
              if (args.length === 0) super(fixedMs);
              else super(...args);
            }
            static now() {
              return fixedMs;
            }
          }
          Object.setPrototypeOf(FrozenDate, RealDate);
          globalThis.Date = FrozenDate;
          localStorage.setItem(
            'gymbay.appearance.v1',
            JSON.stringify({ movement: 'Mínimo', color: 'Lima', mode })
          );
        },
        { iso: FROZEN_DATE_ISO, mode: c.mode }
      );

      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url);
      await page.getByRole('button', { name: /Explorar o treino de exemplo/i }).click();
      await page.locator('.gb-focus').waitFor();

      if (c.nav === 'Métricas') {
        await page.getByRole('button', { name: 'Métricas', exact: true }).click();
        await page.locator('.metrics-grid').waitFor();
      } else if (c.nav === 'Treinos') {
        await page.getByRole('button', { name: 'Treinos', exact: true }).click();
        await page.locator('.history-tab').waitFor();
      } else if (c.nav === 'Protocolo') {
        await page.getByRole('button', { name: 'Protocolo', exact: true }).click();
        await page.getByRole('heading', { name: 'Revisão do plano' }).waitFor();
      } else if (c.nav === 'Séries') {
        const startWorkout = page.getByRole('button', { name: /^Iniciar treino$/i });
        if (await startWorkout.isVisible()) {
          await startWorkout.click();
          await page.locator('.workout-session-bar').waitFor();
        }
        await page.locator('.exercise-row button:enabled').first().click();
        await page.locator('.exercise-runner').waitFor();
      }

      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      await page.waitForTimeout(180);
      assert.deepEqual(errors, [], `Erros em ${c.name}: ${errors.join('; ')}`);

      const buf = await page.screenshot({ animations: 'disabled', fullPage: false });
      await context.close();

      const basePath = resolve(baselineDir, `${c.name}.png`);
      if (updateBaseline) {
        writeFileSync(basePath, buf);
        console.log(`BASELINE ${c.name} (${c.width}x${c.height}, ${c.mode})`);
        report.push({ name: c.name, status: 'updated', bytes: buf.length });
        continue;
      }

      if (!existsSync(basePath)) {
        failed = true;
        mkdirSync(diffDir, { recursive: true });
        writeFileSync(resolve(diffDir, `${c.name}.actual.png`), buf);
        console.log(`FAIL ${c.name}: baseline ausente (${basePath})`);
        report.push({ name: c.name, status: 'missing_baseline' });
        continue;
      }

      const result = compareImages(readFileSync(basePath), buf);
      const pct = (result.diffRatio * 100).toFixed(3);
      if (result.ok) {
        console.log(`PASS ${c.name}: diff ${pct}% (maxΔ=${result.maxChannelDelta})`);
        report.push({ name: c.name, status: 'pass', diffPct: Number(pct), maxChannelDelta: result.maxChannelDelta });
      } else {
        failed = true;
        mkdirSync(diffDir, { recursive: true });
        writeFileSync(resolve(diffDir, `${c.name}.actual.png`), buf);
        if (result.diffPng) writeFileSync(resolve(diffDir, `${c.name}.diff.png`), result.diffPng);
        console.log(`FAIL ${c.name}: ${result.reason} (maxΔ=${result.maxChannelDelta})`);
        report.push({
          name: c.name,
          status: 'fail',
          reason: result.reason,
          diffPct: Number(pct),
          diffPixels: result.diffPixels,
          maxChannelDelta: result.maxChannelDelta,
        });
      }
    }

    if (!updateBaseline && failed) {
      mkdirSync(diffDir, { recursive: true });
      writeFileSync(
        resolve(diffDir, 'summary.json'),
        JSON.stringify(
          {
            frozenDate: FROZEN_DATE_ISO,
            maxChannelDelta: MAX_CHANNEL_DELTA,
            maxDiffRatio: MAX_DIFF_RATIO,
            results: report,
          },
          null,
          2
        )
      );
      process.exitCode = 1;
    } else if (!updateBaseline) {
      console.log(`ALL ${CAPTURES.length} VISUAL REGRESSION CHECKS PASSED (maxΔ<=${MAX_CHANNEL_DELTA}, maxRatio<=${(MAX_DIFF_RATIO * 100).toFixed(2)}%)`);
    }
  } finally {
    await browser?.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

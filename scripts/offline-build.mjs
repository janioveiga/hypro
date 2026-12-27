// Generate an exact allowlist from the finished Vite build. No runtime data is cached.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const assets = (await readdir('dist', { recursive: true }))
  .filter(
    (file) => /\.(?:html|webmanifest|js|css|glb|woff2|png|webp|svg)$/.test(file) && file !== 'sw.js'
  )
  .sort();
const source = await readFile('scripts/offline-worker.js', 'utf8');
const hash = createHash('sha256').update(source);
for (const file of assets) hash.update(file).update(await readFile(join('dist', file)));
await writeFile(
  'dist/sw.js',
  'const version = "baygym-shell-' +
    hash.digest('hex').slice(0, 20) +
    '";\n' +
    'const assets = ' +
    JSON.stringify(assets.map((file) => '/' + file.replaceAll('\\', '/'))) +
    ';\n' +
    source
);

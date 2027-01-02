// Generate a lightweight core precache allowlist + on-demand runtime allowlist for heavy 3D assets.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const allFiles = (await readdir('dist', { recursive: true }))
  .filter(
    (file) => /\.(?:html|webmanifest|js|css|glb|woff2|png|webp|svg)$/.test(file) && file !== 'sw.js'
  )
  .sort();

const isCoreAsset = (file) => {
  if (/\.glb$/i.test(file)) return false;
  if (/\.woff2$/i.test(file)) {
    return /latin(?:|-ext)/i.test(file) && !/vietnamese|cyrillic|greek/i.test(file);
  }
  return true;
};

const coreAssets = allFiles.filter(isCoreAsset);
const runtimeAssets = allFiles.filter((file) => !isCoreAsset(file));

const source = await readFile('scripts/offline-worker.js', 'utf8');
const hash = createHash('sha256').update(source);
for (const file of allFiles) hash.update(file).update(await readFile(join('dist', file)));
await writeFile(
  'dist/sw.js',
  'const version = "baygym-shell-' +
    hash.digest('hex').slice(0, 20) +
    '";\n' +
    'const coreAssets = ' +
    JSON.stringify(coreAssets.map((file) => '/' + file.replaceAll('\\', '/'))) +
    ';\n' +
    'const runtimeAssets = ' +
    JSON.stringify(runtimeAssets.map((file) => '/' + file.replaceAll('\\', '/'))) +
    ';\n' +
    source
);

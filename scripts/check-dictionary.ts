// Run with vite-node scripts/check-dictionary.ts. No profile is read.
// Replace each leaf with null to detect types inferred from sample values.
import assert from 'node:assert/strict';
import { recordSchema } from '../src/core/storage/backupRecords';
import { describeExport, storageDictionary } from '../src/core/storage/dataDictionary';
type FieldSchema = {
  type?: string;
  enum?: unknown[];
  properties?: Record<string, FieldSchema>;
  items?: FieldSchema;
  allOf?: FieldSchema[];
  anyOf?: FieldSchema[];
};
const paths = new Map<string, string>();
function skeleton(field: FieldSchema, path: string): unknown {
  if (field.anyOf)
    return skeleton(field.anyOf.find((s) => s.type !== 'null')!, path);
  if (field.allOf)
    return Object.assign({}, ...field.allOf.map((s) => skeleton(s, path)));
  const type = field.type ?? typeof field.enum?.[0];
  paths.set(path, type);
  if (field.properties)
    return Object.fromEntries(
      Object.entries(field.properties).map(([k, s]) => [
        k,
        skeleton(s, path + '.' + k),
      ]),
    );
  if (field.items?.properties || field.items?.allOf)
    return [skeleton(field.items!, path + '[]')];
  return null;
}
const data = skeleton(recordSchema as FieldSchema, 'data');
const info = describeExport({ data }).dicionario;
for (const [path, type] of paths) {
  if (path.endsWith('[]')) continue;
  const field = info.campos[path];
  assert(field, path);
  assert.equal(field.tipo, type, path);
  assert.equal(field.nome, path.split('.').at(-1));
  assert(field.significado.trim() && field.referencia.trim(), path);
  assert.notEqual(field.significado, field.nome.replaceAll('_', ' '), path);
  if (type === 'array')
    assert.equal(field.tipo_item, paths.get(path + '[]') ?? 'string', path);
}
const empty = describeExport({ scope: 'complete', data: {} }).dicionario;
for (const [path, field] of Object.entries(info.campos))
  assert.deepEqual(empty.campos[path], field, path);
const dictionary = storageDictionary();
delete empty.campos.scope;
assert.deepEqual(dictionary, empty);
for (const [key, value] of Object.entries(info.campos)) assert.deepEqual(dictionary.campos[key], value);
console.log(JSON.stringify(dictionary, null, 2));

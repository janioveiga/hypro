import { afterEach, expect, it } from 'vitest';
import {
  keys,
  readSettings,
  restoreSettings,
  validateSettings,
} from '@/core/storage/profileSettings';
import { defaults } from '@/core/storage/monitoring';

afterEach(() => localStorage.removeItem(keys.monitoring));

it('keeps the original panels enabled for older profiles', () => {
  expect(readSettings().monitoring).toBeUndefined();
  expect(defaults).toMatchObject({
    focusToday: true,
    waterToday: true,
    workouts: true,
    sleepHours: true,
  });
});
it.each([
  false,
  1,
  [],
  'on',
  { water: 1 },
  { random: true },
  { focusToday: null },
])('rejects malformed monitoring settings %j', (value) => {
  expect(() => validateSettings({ monitoring: value })).toThrow();
});
it('undoes monitoring changes on a failed database restore', async () => {
  localStorage.setItem(keys.monitoring, '{"water":false}');
  await expect(
    restoreSettings({ monitoring: { water: true } }, false, async () => {
      throw Error('failed');
    }),
  ).rejects.toThrow('failed');
  expect(readSettings().monitoring).toEqual({ water: false });
});

import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import { storageDictionary } from '@/core/storage/dataDictionary';
import { indicatorKeys } from '@/core/storage/monitoring';
it('documents all flags and keeps them out of the simple archive', async () => {
  const db = new WebHyproRepository({ forceMemory: true });
  const dictionary = storageDictionary();
  const missing = JSON.parse(await exportBackupJson(db));
  expect(missing.settings.monitoring).toBeNull();
  for (const key of indicatorKeys) {
    const path = 'settings.monitoring.' + key;
    expect(dictionary.campos[path]).toMatchObject({
      nome: key,
      tipo: 'boolean',
      referencia: 'settings.monitoring',
    });
    expect(missing.dicionario.campos[path]).toEqual(dictionary.campos[path]);
  }
  localStorage.setItem(
    keys.monitoring,
    JSON.stringify({ ...defaults, water: false }),
  );
  const full = await exportBackupJson(db);
  const simple = JSON.parse(await exportBackupJson(db, 'simple'));
  expect(simple.dicionario.campos['settings.monitoring']).toBeUndefined();
  localStorage.removeItem(keys.monitoring);
  await validateAndImportBackupJson(db, full);
  expect(readSettings().monitoring).toEqual({ ...defaults, water: false });
});

it('merges individual preferences and only removes omitted ones on replacement', async () => {
  localStorage.setItem(keys.monitoring, JSON.stringify({waterToday:false,sleepToday:false}));
  const incoming = {monitoring:{sleepToday:true}};
  await restoreSettings(incoming,false,async () => {});
  expect(readSettings().monitoring).toEqual({waterToday:false,sleepToday:true});
  await restoreSettings(incoming,true,async () => {});
  expect(readSettings().monitoring).toEqual(incoming.monitoring);
});

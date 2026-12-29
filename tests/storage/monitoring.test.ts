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

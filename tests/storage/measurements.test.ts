import { it, expect } from 'vitest';
import { withMeasurements } from '@/core/engine/measurements';
import { measurementKeys } from '@/core/types/measurements';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
const today = '2027-01-15';
it('preserves a check-in and its measurements across partial changes and explicit clearing', () => {
  const base = {
    ...withMeasurements(undefined, today, today, {
      cintura_cm: 75,
      braco_direito_cm: 31.5,
    }),
    creatina_tomada: false,
    nota_excecao_texto: 'teste',
  };
  const row = withMeasurements(base, today, today, {
    cintura_cm: null,
    peso_jejum_kg: 60,
  });
  expect(row).toEqual({ ...base, cintura_cm: null, peso_jejum_kg: 60 });
  expect(() =>
    withMeasurements(undefined, '2027-01-16', today, { torax_cm: 60 }),
  ).toThrow();
  expect(() =>
    withMeasurements(undefined, today, today, { torax_cm: 0 }),
  ).toThrow();
  expect(() => withMeasurements(undefined, today, today, {})).toThrow();
});
it('round trips all measurements in complete and recent backups and merges older files without losing limbs', async () => {
  const source = new WebHyproRepository({ forceMemory: true });
  const values = Object.fromEntries(
    measurementKeys.map((key, i) => [key, 61.5 + i]),
  );
  const row = withMeasurements(undefined, today, today, values);
  await source.saveDailyCheckin(row);
  for (const scope of ['complete', 'simple'] as const) {
    const json = await exportBackupJson(source, scope, today);
    const dest = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(dest, json);
    expect(await dest.getDailyCheckins()).toEqual([row]);
    const file = JSON.parse(json);
    delete file.data.daily_checkins[0].coxa_esquerda_cm;
    file.data.daily_checkins[0].coxa_direita_cm = null;
    await validateAndImportBackupJson(dest, JSON.stringify(file));
    expect(await dest.getDailyCheckins()).toEqual([row]);
    file.data.daily_checkins[0].torax_cm = -1;
    await expect(
      validateAndImportBackupJson(dest, JSON.stringify(file)),
    ).rejects.toThrow();
    expect(await dest.getDailyCheckins()).toEqual([row]);
  }
});

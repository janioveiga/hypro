import { expect, it } from 'vitest';
import { measurementKeys, measurementValues } from '@/core/types/measurements';
import { profileFromProtocol } from '@/core/storage/backupScopes';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import {
  useBayGymStore,
  setBayGymRepositoryForTesting,
} from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { openTestDatabase } from './sqliteHarness';

it('saves initial measurements atomically, merges repeat exports and restores the baseline separately from progress', async () => {
  const db = openTestDatabase(':memory:');
  const state = useBayGymStore.getState;
  setBayGymRepositoryForTesting(db.repo);
  try {
    await state().init();
    const date = state().todayIso;
    const profile = profileFromProtocol(
      createValidSamplePlan(),
      new Date().toISOString(),
    );
    profile.idade = 25;
    const baseline = {
      date,
      ...measurementValues(
        Object.fromEntries(measurementKeys.map((key, i) => [key, 60.25 + i])),
      ),
    };
    profile.medidas_iniciais = baseline;
    db.exec(
      "CREATE TRIGGER fail BEFORE INSERT ON daily_checkins BEGIN SELECT RAISE(ABORT,'failed'); END;",
    );
    await expect(state().saveInitialProfile(profile)).rejects.toThrow('failed');
    expect(await db.repo.getUserProfile()).toBeNull();
    db.exec('DROP TRIGGER fail');
    await state().saveInitialProfile(profile);
    await state().saveInitialProfile(profile);
    expect(await db.repo.getDailyCheckins()).toHaveLength(1);
    expect(state().todayCheckin).toMatchObject(baseline);
    await state().saveMeasurements(date, { cintura_cm: 75 });
    await state().saveInitialProfile({
      ...profile,
      medidas_iniciais: { ...baseline, torax_cm: 88 },
    });
    await state().init();
    expect(state().todayCheckin).toMatchObject({
      cintura_cm: 75,
      torax_cm: 88,
    });
    const backup = await exportBackupJson(db.repo);
    const restored = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(restored, backup);
    expect((await restored.getUserProfile())?.medidas_iniciais).toEqual({
      ...baseline,
      torax_cm: 88,
    });
    expect(await restored.getDailyCheckins()).toEqual([state().todayCheckin]);
    const invalid = JSON.parse(backup);
    invalid.data.user_profile.medidas_iniciais.cintura_cm = 'x';
    await expect(
      validateAndImportBackupJson(restored, JSON.stringify(invalid)),
    ).rejects.toThrow();
  } finally {
    setBayGymRepositoryForTesting(null);
    db.close();
  }
});

import { describe, it, expect } from 'vitest';
import {
  computeWorkoutXp,
  computeLevelFromXp,
  computeDailyThemeMode,
} from '@/core/engine/gamificationEngine';

describe('gamificationEngine — precision XP, minimal concluido_direto XP, levels & physiological theme', () => {
  it('awards full base + precision bonuses for accurate RIR, ROM, rest ±20%, calibration set & deload respect', () => {
    const award = computeWorkoutXp({
      exercises: [
        {
          exercicio_id: 'elevacao_lateral_halter',
          concluido_direto: false,
          target: { rirMin: 1, rirMax: 2, restSeg: 75 },
          sets: [
            {
              tipo_serie: 'trabalho',
              status_serie: 'concluida',
              rir_real: 2,
              amplitude_rom: 'completa',
              descanso_real_seg: 78,
            },
            {
              tipo_serie: 'calibracao',
              status_serie: 'concluida',
              rir_real: 1,
              amplitude_rom: 'completa',
              descanso_real_seg: 75,
            },
          ],
        },
      ],
      isDeloadOverrideActive: true,
      respectedDeloadTargets: true,
    });

    expect(award.precision_bonus).toBe(true);
    expect(award.precisionBonusXp).toBeGreaterThan(0);
    expect(award.directCompletionXp).toBe(0);
    expect(award.totalXp).toBe(award.baseXp + award.precisionBonusXp);
  });

  it('awards ONLY minimal completion XP (10 XP per exercise, precision_bonus: false) for concluido_direto', () => {
    const award = computeWorkoutXp({
      exercises: [
        {
          exercicio_id: 'supino_inclinado_halter',
          concluido_direto: true,
          target: { rirMin: 1, rirMax: 2, restSeg: 150 },
          sets: [],
        },
        {
          exercicio_id: 'remada_apoiada_peito',
          concluido_direto: true,
          target: { rirMin: 1, rirMax: 2, restSeg: 120 },
          sets: [],
        },
      ],
    });

    expect(award.totalXp).toBe(20);
    expect(award.directCompletionXp).toBe(20);
    expect(award.precisionBonusXp).toBe(0);
    expect(award.precision_bonus).toBe(false);
  });

  it('computes progressive level and progressPct accurately from totalXp', () => {
    const lvl1 = computeLevelFromXp(0);
    expect(lvl1.level).toBe(1);
    expect(lvl1.currentLevelXp).toBe(0);
    expect(lvl1.nextLevelXp).toBe(200);
    expect(lvl1.progressPct).toBe(0);

    const lvl2 = computeLevelFromXp(250);
    expect(lvl2.level).toBe(2);
    expect(lvl2.currentLevelXp).toBe(50);
    expect(lvl2.nextLevelXp).toBe(300);
    expect(lvl2.progressPct).toBe(17);

    const lvl3 = computeLevelFromXp(500);
    expect(lvl3.level).toBe(3);
    expect(lvl3.currentLevelXp).toBe(0);
  });

  it('selects dynamic physiological theme mode by clinical and mesocycle priority', () => {
    expect(computeDailyThemeMode({ hasPainWarning: true, isDeloadActive: true })).toBe('atencao');
    expect(computeDailyThemeMode({ lowSleepQualityAlert: true })).toBe('atencao');
    expect(computeDailyThemeMode({ isDeloadActive: true, isCalibrationWeek: true })).toBe('deload');
    expect(computeDailyThemeMode({ isCalibrationWeek: true, hasDoubleProgressionReady: true })).toBe('calibracao');
    expect(computeDailyThemeMode({ hasDoubleProgressionReady: true })).toBe('pr');
    expect(computeDailyThemeMode({})).toBe('turbo');
  });
});

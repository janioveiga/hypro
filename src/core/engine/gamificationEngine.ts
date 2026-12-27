import type { RomRating, SetStatus, SetType } from '@/core/types/logs';

export type PhysiologicalThemeMode = 'turbo' | 'pr' | 'calibracao' | 'deload' | 'atencao';

export interface WorkoutXpSetSample {
  tipo_serie: SetType;
  status_serie: SetStatus;
  rir_real: number | null;
  amplitude_rom: RomRating | null;
  descanso_real_seg: number | null;
}

export interface WorkoutXpExerciseInput {
  exercicio_id: string;
  concluido_direto: boolean;
  sets: WorkoutXpSetSample[];
  target: {
    rirMin: number;
    rirMax: number;
    restSeg: number;
  };
}

export interface WorkoutXpInput {
  exercises: WorkoutXpExerciseInput[];
  isDeloadOverrideActive?: boolean;
  respectedDeloadTargets?: boolean;
}

export interface XpAward {
  totalXp: number;
  baseXp: number;
  precisionBonusXp: number;
  directCompletionXp: number;
  precision_bonus: boolean;
  breakdown: string[];
}

export interface LevelProgress {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export interface DailyThemeSignals {
  hasPainWarning?: boolean;
  lowSleepQualityAlert?: boolean;
  sleepBelowMin?: boolean;
  highFatigue?: boolean;
  isDeloadActive?: boolean;
  isCalibrationWeek?: boolean;
  hasDoubleProgressionReady?: boolean;
  hasRecentPr?: boolean;
}

const DIRECT_COMPLETION_XP_PER_EXERCISE = 10;
const BASE_WORKING_SET_XP = 20;
const BONUS_FULL_ROM_XP = 8;
const BONUS_RIR_IN_RANGE_XP = 10;
const BONUS_REST_IN_RANGE_XP = 7;
const BONUS_CALIBRATION_SET_XP = 15;
const BONUS_DELOAD_RESPECT_XP = 40;

/**
 * Computes scientifically aligned XP for a workout:
 * - Rewards execution precision (RIR in target range, full ROM, rest ±20%, calibration sets, deload respect).
 * - `concluido_direto` awards ONLY minimal completion XP (`10` XP per exercise, `precision_bonus: false`).
 */
export function computeWorkoutXp(summary: WorkoutXpInput): XpAward {
  let baseXp = 0;
  let precisionBonusXp = 0;
  let directCompletionXp = 0;
  const breakdown: string[] = [];

  for (const ex of summary.exercises) {
    if (ex.concluido_direto) {
      directCompletionXp += DIRECT_COMPLETION_XP_PER_EXERCISE;
      breakdown.push(`${ex.exercicio_id}: +${DIRECT_COMPLETION_XP_PER_EXERCISE} XP (concluído direto)`);
      continue;
    }

    const verifiedSets = ex.sets.filter(
      (s) => s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada'
    );

    for (const s of verifiedSets) {
      baseXp += BASE_WORKING_SET_XP;

      if (s.amplitude_rom === 'completa') {
        precisionBonusXp += BONUS_FULL_ROM_XP;
      }

      if (s.rir_real !== null && s.rir_real >= ex.target.rirMin && s.rir_real <= ex.target.rirMax) {
        precisionBonusXp += BONUS_RIR_IN_RANGE_XP;
      }

      if (s.descanso_real_seg !== null && ex.target.restSeg > 0) {
        const ratio = s.descanso_real_seg / ex.target.restSeg;
        if (ratio >= 0.8 && ratio <= 1.2) {
          precisionBonusXp += BONUS_REST_IN_RANGE_XP;
        }
      }

      if (s.tipo_serie === 'calibracao') {
        precisionBonusXp += BONUS_CALIBRATION_SET_XP;
        breakdown.push(`${ex.exercicio_id}: +${BONUS_CALIBRATION_SET_XP} XP (calibração de RIR)`);
      }
    }
  }

  if (summary.isDeloadOverrideActive && summary.respectedDeloadTargets) {
    precisionBonusXp += BONUS_DELOAD_RESPECT_XP;
    breakdown.push(`Deload respeitado: +${BONUS_DELOAD_RESPECT_XP} XP`);
  }

  const totalXp = baseXp + precisionBonusXp + directCompletionXp;
  return {
    totalXp,
    baseXp,
    precisionBonusXp,
    directCompletionXp,
    precision_bonus: precisionBonusXp > 0,
    breakdown,
  };
}

/**
 * Computes progressive user level and bar progress from cumulative XP.
 * Level L requires `200 + (L - 1) * 100` XP to advance to L + 1.
 */
export function computeLevelFromXp(totalXp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let required = 200;

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = 200 + (level - 1) * 100;
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: required,
    progressPct: Math.min(100, Math.round((remaining / required) * 100)),
  };
}

/**
 * Selects the vibrant neon accent theme dynamically according to physiological state priority.
 */
export function computeDailyThemeMode(signals: DailyThemeSignals): PhysiologicalThemeMode {
  if (
    signals.hasPainWarning ||
    signals.lowSleepQualityAlert ||
    signals.sleepBelowMin ||
    signals.highFatigue
  ) {
    return 'atencao';
  }
  if (signals.isDeloadActive) {
    return 'deload';
  }
  if (signals.isCalibrationWeek) {
    return 'calibracao';
  }
  if (signals.hasDoubleProgressionReady || signals.hasRecentPr) {
    return 'pr';
  }
  return 'turbo';
}

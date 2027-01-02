import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { estimateHistoryCalories, historyWorkoutTime } from '@/core/engine/history';
import type { MuscleGroup } from '@/core/types/catalog';
import type {
  DailyCheckinLog,
  ExerciseExecutionLog,
  SetLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';
import { MUSCLE_LABELS } from '@/core/utils/muscleLabels';
import type { MetricsPeriod } from './metricsDashboard';

export type MuscleFatigueStatus =
  | 'enfraquecido'
  | 'recuperado'
  | 'em_recuperacao'
  | 'fadigado';

export interface MuscleFatigueEntry {
  group: MuscleGroup;
  label: string;
  status: MuscleFatigueStatus;
  /** 0 (fully recovered / no fatigue) to 100 (heavily fatigued) */
  fatiguePct: number;
  /** 0 to 100 readiness/recovery estimate */
  recoveryPct: number;
  /** Hours since most recent stimulus within 7 days, or null if > 7d / never */
  hoursSinceLastStimulus: number | null;
  /** Effective sets in the last 7 days (primary 1.0 + synergist 0.5) */
  weeklyEffectiveSets: number;
  /** Direct (primary) sets in the last 7 days */
  weeklyDirectSets: number;
  mev: number;
  mav: number;
  mrv: number;
  recoveryWindowHours: number;
}

export interface MuscleFatigueSummary {
  entries: MuscleFatigueEntry[];
  byGroup: Record<MuscleGroup, MuscleFatigueEntry>;
  counts: Record<MuscleFatigueStatus, number>;
  hasRecentData: boolean;
}

export interface WorkoutDetailDayPoint {
  date: string;
  durationSec: number;
  caloriesKcal: number;
  exercisesCount: number;
  setsCount: number;
  repsCount: number;
  volumeLoadKg: number;
}

export interface MuscleRegionLoad {
  group: MuscleGroup;
  label: string;
  effectiveSets: number;
  /** Normalized 0..1 relative to the most-trained muscle group in the period */
  intensity: number;
}

export interface WorkoutDetailsSummary {
  period: MetricsPeriod;
  days: WorkoutDetailDayPoint[];
  totals: {
    workoutsCount: number;
    durationSec: number;
    caloriesKcal: number | null;
    exercisesCount: number;
    setsCount: number;
    repsCount: number;
    volumeLoadKg: number;
  };
  muscleRegions: MuscleRegionLoad[];
  intensityByGroup: Record<MuscleGroup, number>;
  topGroups: MuscleGroup[];
}

export const ALL_MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'peito',
  'costas',
  'quadriceps',
  'posterior_coxa',
  'deltoides',
  'triceps',
  'biceps',
  'panturrilhas',
  'core',
];

interface MuscleReference {
  recoveryHours: number;
  mev: number;
  mav: number;
  mrv: number;
}

const MUSCLE_REFERENCES: Record<MuscleGroup, MuscleReference> = {
  peito: { recoveryHours: 60, mev: 8, mav: 14, mrv: 20 },
  costas: { recoveryHours: 60, mev: 10, mav: 16, mrv: 22 },
  quadriceps: { recoveryHours: 72, mev: 8, mav: 14, mrv: 20 },
  posterior_coxa: { recoveryHours: 72, mev: 6, mav: 12, mrv: 16 },
  deltoides: { recoveryHours: 48, mev: 8, mav: 16, mrv: 22 },
  triceps: { recoveryHours: 48, mev: 6, mav: 12, mrv: 18 },
  biceps: { recoveryHours: 48, mev: 6, mav: 12, mrv: 18 },
  panturrilhas: { recoveryHours: 48, mev: 6, mav: 12, mrv: 16 },
  core: { recoveryHours: 36, mev: 4, mav: 10, mrv: 16 },
};

function parseSessionTimestampMs(session: WorkoutSessionLog): number {
  const raw = session.finished_at ?? session.started_at;
  if (raw) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  const fallback = Date.parse(`${session.date.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(fallback) ? fallback : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeMuscleFatigue(params: {
  todayIso: string;
  nowIso?: string;
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  activePlan?: PlanoAtivo | null;
}): MuscleFatigueSummary {
  const nowMs = params.nowIso
    ? Date.parse(params.nowIso)
    : Date.parse(`${params.todayIso.slice(0, 10)}T23:59:59Z`);

  const completedSessions = new Map<string, { session: WorkoutSessionLog; tsMs: number }>();
  for (const session of params.workoutSessions) {
    if (session.status !== 'completed') continue;
    completedSessions.set(session.id, {
      session,
      tsMs: parseSessionTimestampMs(session),
    });
  }

  const setsByExec = new Map<string, SetLog[]>();
  for (const s of params.setLogs) {
    if (s.tipo_serie === 'aquecimento' || s.status_serie === 'pulada') continue;
    const arr = setsByExec.get(s.exercise_execution_id);
    if (arr) arr.push(s);
    else setsByExec.set(s.exercise_execution_id, [s]);
  }

  const accum = new Map<
    MuscleGroup,
    {
      weeklyEffectiveSets: number;
      weeklyDirectSets: number;
      minHours: number | null;
      residualScore: number;
    }
  >();

  for (const group of ALL_MUSCLE_GROUPS) {
    accum.set(group, {
      weeklyEffectiveSets: 0,
      weeklyDirectSets: 0,
      minHours: null,
      residualScore: 0,
    });
  }

  let hasRecentData = false;

  for (const exec of params.exerciseExecutions) {
    const parent = completedSessions.get(exec.session_id);
    if (!parent) continue;

    const hoursSince = Math.max(0, (nowMs - parent.tsMs) / 3_600_000);
    if (hoursSince > 168) continue;

    const exId = exec.substituted_exercicio_id ?? exec.exercicio_id;
    const catalog = getCatalogExercise(exId);
    if (!catalog) continue;

    const validSets = setsByExec.get(exec.id) ?? [];
    let setCount = 0;
    let intensitySum = 0;

    if (exec.concluido_direto) {
      setCount = Math.max(0, exec.prescribed_sets) * 0.7;
      intensitySum = setCount;
    } else {
      for (const s of validSets) {
        setCount += 1;
        let mult = 1.0;
        if (s.rir_real !== null && s.rir_real <= 1) mult += 0.18;
        else if (s.rir_real !== null && s.rir_real >= 4) mult -= 0.15;
        if (s.fadiga_alta_serie) mult += 0.12;
        if (s.observacao_padrao === 'falha_tecnica') mult += 0.15;
        intensitySum += mult;
      }
    }

    if (setCount <= 0) continue;
    hasRecentData = true;

    const deloadFactor = parent.session.override_type_applied === 'deload' ? 0.65 : 1.0;
    const avgIntensity = (intensitySum / setCount) * deloadFactor;

    const applyStimulus = (group: MuscleGroup, weight: number, isPrimary: boolean) => {
      const bucket = accum.get(group);
      if (!bucket) return;
      const ref = MUSCLE_REFERENCES[group];
      const effSets = setCount * weight;
      bucket.weeklyEffectiveSets += effSets;
      if (isPrimary) bucket.weeklyDirectSets += setCount;
      if (bucket.minHours === null || hoursSince < bucket.minHours) {
        bucket.minHours = hoursSince;
      }
      // Physiological exponential recovery decay based on muscle recovery window
      const normalizedDose = Math.min(1.15, (effSets * avgIntensity) / Math.max(3.5, ref.mev * 0.55));
      const decay = Math.exp(-hoursSince / (ref.recoveryHours * 0.55));
      bucket.residualScore += normalizedDose * decay;
    };

    applyStimulus(catalog.grupo_primario, 1.0, true);
    for (const syn of catalog.grupos_sinergistas) {
      if (syn !== catalog.grupo_primario) {
        applyStimulus(syn, 0.5, false);
      }
    }
  }

  const planTargets = params.activePlan?.mesociclo_ativo?.metas_semanais_dinamicas?.[0]
    ?.volume_semanal_por_grupo as Partial<Record<MuscleGroup, number>> | undefined;

  const counts: Record<MuscleFatigueStatus, number> = {
    enfraquecido: 0,
    recuperado: 0,
    em_recuperacao: 0,
    fadigado: 0,
  };

  const entries: MuscleFatigueEntry[] = ALL_MUSCLE_GROUPS.map((group) => {
    const ref = MUSCLE_REFERENCES[group];
    const bucket = accum.get(group)!;
    const mav =
      typeof planTargets?.[group] === 'number' && planTargets[group]! > 0
        ? planTargets[group]!
        : ref.mav;
    const mev = Math.min(ref.mev, mav);
    const mrv = Math.max(ref.mrv, mav + 4);

    const weeklyEffectiveSets = round1(bucket.weeklyEffectiveSets);
    const weeklyDirectSets = round1(bucket.weeklyDirectSets);

    let fatiguePct = Math.round(Math.min(100, bucket.residualScore * 100));
    if (weeklyEffectiveSets > mrv && bucket.minHours !== null) {
      fatiguePct = Math.max(fatiguePct, 70);
    }

    let status: MuscleFatigueStatus;
    if (bucket.minHours === null || bucket.minHours > 168 || weeklyEffectiveSets <= 0) {
      status = 'enfraquecido';
      fatiguePct = 0;
    } else if (fatiguePct >= 65) {
      status = 'fadigado';
    } else if (fatiguePct >= 25) {
      status = 'em_recuperacao';
    } else {
      status = 'recuperado';
    }

    counts[status] += 1;

    return {
      group,
      label: MUSCLE_LABELS[group],
      status,
      fatiguePct,
      recoveryPct: status === 'enfraquecido' ? 100 : Math.max(0, 100 - fatiguePct),
      hoursSinceLastStimulus: bucket.minHours === null ? null : Math.round(bucket.minHours),
      weeklyEffectiveSets,
      weeklyDirectSets,
      mev,
      mav,
      mrv,
      recoveryWindowHours: ref.recoveryHours,
    };
  });

  const byGroup = Object.fromEntries(entries.map((entry) => [entry.group, entry])) as Record<
    MuscleGroup,
    MuscleFatigueEntry
  >;

  return { entries, byGroup, counts, hasRecentData };
}

export function computeWorkoutDetailsSummary(params: {
  todayIso: string;
  period: MetricsPeriod;
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  recentCheckins: readonly Pick<DailyCheckinLog, 'date' | 'peso_jejum_kg'>[];
  initialWeight: number | null;
}): WorkoutDetailsSummary {
  const cursor = new Date(`${params.todayIso.slice(0, 10)}T00:00:00Z`);
  cursor.setUTCDate(cursor.getUTCDate() - params.period + 1);

  const days: WorkoutDetailDayPoint[] = Array.from({ length: params.period }, () => {
    const iso = cursor.toISOString().slice(0, 10);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    return {
      date: iso,
      durationSec: 0,
      caloriesKcal: 0,
      exercisesCount: 0,
      setsCount: 0,
      repsCount: 0,
      volumeLoadKg: 0,
    };
  });

  const dayMap = new Map(days.map((d) => [d.date, d]));

  // Resolve non-retrospective weight per date for calorie estimates
  const weightReadings = params.recentCheckins
    .filter((row) => row.peso_jejum_kg !== null && row.peso_jejum_kg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const weightForDate = (dateIso: string): number | null => {
    let w = params.initialWeight;
    for (const row of weightReadings) {
      if (row.date.slice(0, 10) <= dateIso) w = row.peso_jejum_kg;
      else break;
    }
    return w && w > 0 ? w : null;
  };

  const completedInPeriod = new Map<string, WorkoutSessionLog>();
  for (const session of params.workoutSessions) {
    if (session.status !== 'completed') continue;
    const key = session.date.slice(0, 10);
    if (dayMap.has(key)) {
      completedInPeriod.set(session.id, session);
    }
  }

  const execsBySession = new Map<string, ExerciseExecutionLog[]>();
  const setsBySession = new Map<string, SetLog[]>();
  const setsByExec = new Map<string, SetLog[]>();

  for (const exec of params.exerciseExecutions) {
    if (!completedInPeriod.has(exec.session_id)) continue;
    const list = execsBySession.get(exec.session_id);
    if (list) list.push(exec);
    else execsBySession.set(exec.session_id, [exec]);
  }

  const validExecIds = new Set(
    [...execsBySession.values()].flat().map((e) => e.id)
  );
  const execSessionLookup = new Map(
    [...execsBySession.values()].flat().map((e) => [e.id, e.session_id])
  );

  for (const s of params.setLogs) {
    if (!validExecIds.has(s.exercise_execution_id)) continue;
    const arr = setsByExec.get(s.exercise_execution_id);
    if (arr) arr.push(s);
    else setsByExec.set(s.exercise_execution_id, [s]);

    const sid = execSessionLookup.get(s.exercise_execution_id);
    if (sid) {
      const sArr = setsBySession.get(sid);
      if (sArr) sArr.push(s);
      else setsBySession.set(sid, [s]);
    }
  }

  const muscleLoadMap = new Map<MuscleGroup, number>(
    ALL_MUSCLE_GROUPS.map((g) => [g, 0])
  );

  let anyCalorieValue = false;

  for (const [sessionId, session] of completedInPeriod.entries()) {
    const key = session.date.slice(0, 10);
    const day = dayMap.get(key)!;
    const execs = execsBySession.get(sessionId) ?? [];
    const sessSets = setsBySession.get(sessionId) ?? [];

    const timing = historyWorkoutTime(session, execs, sessSets);
    if (timing.seconds !== null && timing.seconds > 0) {
      day.durationSec += timing.seconds;
      const kcal = estimateHistoryCalories(3.5, weightForDate(key), timing.seconds);
      if (kcal !== null) {
        day.caloriesKcal += kcal;
        anyCalorieValue = true;
      }
    }

    for (const exec of execs) {
      const exId = exec.substituted_exercicio_id ?? exec.exercicio_id;
      const catalog = getCatalogExercise(exId);
      const validSets = (setsByExec.get(exec.id) ?? []).filter(
        (s) => s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada'
      );

      if (exec.concluido_direto || validSets.length > 0) {
        day.exercisesCount += 1;
      }

      if (exec.concluido_direto) {
        if (catalog) {
          const eff = Math.max(0, exec.prescribed_sets);
          muscleLoadMap.set(
            catalog.grupo_primario,
            (muscleLoadMap.get(catalog.grupo_primario) ?? 0) + eff
          );
          for (const syn of catalog.grupos_sinergistas) {
            if (syn !== catalog.grupo_primario) {
              muscleLoadMap.set(syn, (muscleLoadMap.get(syn) ?? 0) + eff * 0.5);
            }
          }
        }
        continue;
      }

      for (const s of validSets) {
        const reps = Math.max(0, s.reps_feitas ?? 0);
        const load = Math.max(0, s.carga_kg ?? 0);
        day.setsCount += 1;
        day.repsCount += reps;
        day.volumeLoadKg += load * reps;
      }

      if (catalog && validSets.length > 0) {
        muscleLoadMap.set(
          catalog.grupo_primario,
          (muscleLoadMap.get(catalog.grupo_primario) ?? 0) + validSets.length
        );
        for (const syn of catalog.grupos_sinergistas) {
          if (syn !== catalog.grupo_primario) {
            muscleLoadMap.set(
              syn,
              (muscleLoadMap.get(syn) ?? 0) + validSets.length * 0.5
            );
          }
        }
      }
    }
  }

  for (const d of days) {
    d.volumeLoadKg = round1(d.volumeLoadKg);
    d.caloriesKcal = Math.round(d.caloriesKcal);
  }

  const maxLoad = Math.max(0, ...muscleLoadMap.values());
  const muscleRegions: MuscleRegionLoad[] = ALL_MUSCLE_GROUPS.map((group) => {
    const effectiveSets = round1(muscleLoadMap.get(group) ?? 0);
    return {
      group,
      label: MUSCLE_LABELS[group],
      effectiveSets,
      intensity: maxLoad > 0 ? Math.min(1, effectiveSets / maxLoad) : 0,
    };
  }).sort((a, b) => b.effectiveSets - a.effectiveSets);

  const intensityByGroup = Object.fromEntries(
    muscleRegions.map((item) => [item.group, item.intensity])
  ) as Record<MuscleGroup, number>;

  const topGroups = muscleRegions
    .filter((item) => item.effectiveSets > 0)
    .slice(0, 4)
    .map((item) => item.group);

  const totals = {
    workoutsCount: completedInPeriod.size,
    durationSec: days.reduce((acc, d) => acc + d.durationSec, 0),
    caloriesKcal: anyCalorieValue
      ? Math.round(days.reduce((acc, d) => acc + d.caloriesKcal, 0))
      : null,
    exercisesCount: days.reduce((acc, d) => acc + d.exercisesCount, 0),
    setsCount: days.reduce((acc, d) => acc + d.setsCount, 0),
    repsCount: days.reduce((acc, d) => acc + d.repsCount, 0),
    volumeLoadKg: round1(days.reduce((acc, d) => acc + d.volumeLoadKg, 0)),
  };

  return {
    period: params.period,
    days,
    totals,
    muscleRegions,
    intensityByGroup,
    topGroups,
  };
}

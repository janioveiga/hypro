import type {
  CardioLog,
  ExerciseExecutionLog,
  HydrationLog,
  SetLog,
  SleepLog,
  WorkoutSessionLog,
} from '@/core/types/logs';

export type MetricsPeriod = 7 | 14 | 28;

interface MetricsInput {
  todayIso: string;
  period: MetricsPeriod;
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  cardioLogs: readonly CardioLog[];
  hydrationLogs: readonly HydrationLog[];
  sleepLogs: readonly SleepLog[];
}

interface MetricsDay {
  date: string;
  workouts: number;
  verifiedSets: number;
  unverifiedSets: number;
  cardioSeconds: number | null;
  sleepHours: number | null;
  waterMl: number | null;
}

type DailyValues = Omit<MetricsDay, 'date'>;

function summarize(days: readonly MetricsDay[], key: keyof DailyValues) {
  let total = 0;
  let recordedDays = 0;
  for (const day of days) {
    const value = day[key];
    if (value !== null) {
      total += value;
      recordedDays++;
    }
  }
  return {
    total,
    recordedDays,
    average: recordedDays > 0 ? total / recordedDays : null,
  };
}

export function buildMetricsDashboard(input: MetricsInput) {
  // Advance calendar dates in UTC so a daylight-saving transition cannot skip a column.
  const date = new Date(`${input.todayIso.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - input.period + 1);
  const days = Array.from({ length: input.period }, (): MetricsDay => {
    const iso = date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 1);
    return {
      date: iso,
      workouts: 0,
      verifiedSets: 0,
      unverifiedSets: 0,
      cardioSeconds: null,
      sleepHours: null,
      waterMl: null,
    };
  });
  const daysByDate = new Map(days.map((day) => [day.date, day]));
  const completedSessions = new Map<string, MetricsDay>();

  for (const session of input.workoutSessions) {
    const day = daysByDate.get(session.date.slice(0, 10));
    if (day && session.status === 'completed') {
      day.workouts++;
      completedSessions.set(session.id, day);
    }
  }

  const verifiedExecutions = new Map<string, MetricsDay>();
  for (const execution of input.exerciseExecutions) {
    const day = completedSessions.get(execution.session_id);
    if (!day) continue;

    // Match the review engine: direct completion contributes only prescribed unverified sets.
    if (execution.concluido_direto) {
      day.unverifiedSets += execution.prescribed_sets;
    } else {
      verifiedExecutions.set(execution.id, day);
    }
  }

  for (const set of input.setLogs) {
    if (set.tipo_serie === 'aquecimento' || set.status_serie === 'pulada') continue;
    const day = verifiedExecutions.get(set.exercise_execution_id);
    if (day) day.verifiedSets++;
  }

  for (const log of input.cardioLogs) {
    const day = daysByDate.get(log.date.slice(0, 10));
    if (day) {
      day.cardioSeconds =
        (day.cardioSeconds ?? 0) +
        Math.max(0, log.duracao_real_seg) +
        Math.max(0, log.tempo_prolongado_seg);
    }
  }

  for (const log of input.hydrationLogs) {
    const day = daysByDate.get(log.date.slice(0, 10));
    if (day) day.waterMl = (day.waterMl ?? 0) + log.agua_ml;
  }

  for (const log of input.sleepLogs) {
    const day = daysByDate.get(log.date.slice(0, 10));
    if (day) day.sleepHours = log.horas_sono;
  }

  return {
    days,
    workouts: summarize(days, 'workouts').total,
    verifiedSets: summarize(days, 'verifiedSets').total,
    unverifiedSets: summarize(days, 'unverifiedSets').total,
    cardio: summarize(days, 'cardioSeconds'),
    sleep: summarize(days, 'sleepHours'),
    hydration: summarize(days, 'waterMl'),
  };
}

import { computeWorkoutElapsedMs } from './metricsEngine';
import type {
  CardioLog, DailyCheckinLog, ExerciseExecutionLog, HydrationLog, MealLog, SetLog,
  SleepLog, WorkoutSessionLog,
} from '@/core/types/logs';

export type HistoryEdit =
  | { kind: 'workout'; record: WorkoutSessionLog }
  | { kind: 'set'; record: SetLog }
  | { kind: 'cardio'; record: CardioLog }
  | { kind: 'meal'; record: MealLog }
  | { kind: 'water'; record: HydrationLog }
  | { kind: 'sleep'; record: SleepLog }
  | { kind: 'checkin'; record: DailyCheckinLog };

export function summarizeHistoryWorkout(executions: readonly ExerciseExecutionLog[], sets: readonly SetLog[]) {
  const verified = new Set(executions.filter((e) => !e.concluido_direto).map((e) => e.id));
  const working = sets.filter((s) =>
    verified.has(s.exercise_execution_id) && s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada'
  );
  return {
    verifiedSets: working.length,
    unverifiedSets: executions.reduce((sum, e) => sum + (e.concluido_direto ? e.prescribed_sets : 0), 0),
    tonnageKg: working.reduce((sum, s) => sum + (s.carga_kg ?? 0) * (s.reps_feitas ?? 0), 0),
  };
}

export function estimateHistoryCalories(met: number, weightKg: number | null, seconds: number) {
  return weightKg !== null && weightKg > 0 ? met * weightKg * seconds / 3600 : null;
}

export function historyWorkoutTime(
  session: WorkoutSessionLog,
  executions: readonly ExerciseExecutionLog[],
  sets: readonly SetLog[]
) {
  const executed = sets.filter((set) => set.status_serie !== 'pulada');
  const restValues = executed.flatMap((set) => set.descanso_real_seg === null ? [] : [set.descanso_real_seg]);
  const direct = executions.filter((exec) => exec.concluido_direto);
  const recordedSeconds = executed.reduce((sum, set) =>
    sum + (set.tempo_execucao_serie_seg ?? 0) + (set.descanso_real_seg ?? 0), 0);
  const sessionMinutes = session.tempo_total_treino_min ?? 0;
  const hasSessionTime = sessionMinutes > 0;
  const elapsedMinutes = session.finished_at === null ? null
    : Math.max(1, Math.round(computeWorkoutElapsedMs(session, Date.parse(session.finished_at)) / 60_000));
  // A direct-only session's wall time measures the interaction, unless the saved duration was corrected.
  const matchesWallTime = elapsedMinutes === null || sessionMinutes === elapsedMinutes;
  const needsEstimate = direct.length > 0 &&
    (!hasSessionTime || (direct.length === executions.length && matchesWallTime));
  const directSeconds = direct.reduce((sum, exec) => {
    const reps = (exec.prescribed_reps_min + exec.prescribed_reps_max) / 2;
    return sum + reps * 3 * exec.prescribed_sets + Math.max(0, exec.prescribed_sets - 1) * exec.prescribed_rest_seg;
  }, 0);
  const seconds = needsEstimate ? recordedSeconds + directSeconds
    : hasSessionTime ? sessionMinutes * 60
      : recordedSeconds > 0 ? recordedSeconds : null;
  return {
    seconds,
    estimated: needsEstimate,
    partial: session.status !== 'completed' || (!hasSessionTime && !needsEstimate) ||
      (needsEstimate && executions.length !== direct.length),
    restSeconds: restValues.length ? restValues.reduce((sum, value) => sum + value, 0) : null,
    restCount: restValues.length,
    restPartial: direct.length > 0 || restValues.length < executed.length,
  };
}

export function historyCardioEstimate(log: CardioLog, weightKg: number | null) {
  const seconds = Math.max(0, log.duracao_real_seg) + Math.max(0, log.tempo_prolongado_seg);
  const met = { Z2: 4, moderada: 5, alta: 8 }[log.intensidade];
  return { seconds, met, calories: estimateHistoryCalories(met, weightKg, seconds) };
}

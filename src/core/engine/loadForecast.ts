import type {
  ExerciseExecutionLog,
  SetLog,
  SetType,
  WorkoutSessionLog,
} from '../types/logs';
import { computeE1rmAdjustedRir } from './metricsEngine';

export interface ForecastArgs {
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  execution: ExerciseExecutionLog;
  setIndex: number;
  /** One-based position after warmups, even if the warmup count has changed. */
  workIndex?: number;
  type: SetType;
  repsMin: number;
  repsMax: number;
  rirMin: number;
}

export interface LoadForecast {
  kg: number | null;
  sessions: number;
  reason: string;
}

const movement = (e: ExerciseExecutionLog) =>
  e.substituted_exercicio_id ?? e.exercicio_id;
const pain = (s: SetLog) => (s.dor_0_10 ?? 0) > 0;
const concern = (s: SetLog) => (s.dor_0_10 ?? 0) >= 3 || s.red_flags.length > 0;
const difficulty = (s: SetLog) =>
  s.fadiga_alta_serie ||
  s.observacao_padrao === 'dificil' ||
  s.observacao_padrao === 'falha_tecnica' ||
  s.amplitude_rom === 'comprometida' ||
  s.amplitude_rom === 'parcial';

function complete(
  s: SetLog,
): s is SetLog & { carga_kg: number; reps_feitas: number; rir_real: number } {
  return (
    s.status_serie === 'concluida' &&
    s.carga_kg != null &&
    s.carga_kg > 0 &&
    s.reps_feitas != null &&
    s.reps_feitas > 0 &&
    s.rir_real != null &&
    s.rir_real >= 0
  );
}

function growthReady(s: SetLog, e: ExerciseExecutionLog) {
  if (!complete(s) || difficulty(s) || pain(s) || s.amplitude_rom !== 'completa') return false;
  if (s.tipo_serie !== 'trabalho' && s.tipo_serie !== 'calibracao') return false;
  const minReps = s.meta_individual?.reps_alvo ?? e.prescribed_reps_max;
  const minRir =
    s.tipo_serie === 'calibracao' ? 0 : (s.meta_individual?.rir_alvo ?? e.prescribed_rir_min);
  return s.reps_feitas >= minReps && s.rir_real >= minRir;
}

// Conservative local heuristic. A forecast is never a prescribed load or an edit.
export function forecastLoad(args: ForecastArgs): LoadForecast {
  const { execution, type, workIndex, setIndex, repsMin, repsMax, rirMin } =
    args;
  const none = (reason: string): LoadForecast => ({
    kg: null,
    reason,
    sessions: 0,
  });
  if (
    type === 'aquecimento' ||
    type === 'calibracao' ||
    (workIndex != null &&
      (workIndex < 1 || workIndex > execution.prescribed_sets))
  )
    return none('Sem previsão para este tipo de série.');
  const current = args.workoutSessions.find(
    (s) => s.id === execution.session_id,
  );
  if (current?.override_type_applied)
    return none('Siga o ajuste temporário do plano.');
  const target = movement(execution);
  const executions = new Map(
    args.exerciseExecutions
      .filter((e) => movement(e) === target && !e.concluido_direto)
      .map((e) => [e.id, e]),
  );
  executions.set(execution.id, execution);
  const byExecution = new Map<string, SetLog[]>();
  const bySession = new Map<string, ExerciseExecutionLog[]>();
  for (const e of executions.values()) {
    const entries = bySession.get(e.session_id) ?? [];
    entries.push(e);
    bySession.set(e.session_id, entries);
  }
  for (const s of args.setLogs) {
    if (!executions.has(s.exercise_execution_id) || s.status_serie === 'pulada')
      continue;
    const entries = byExecution.get(s.exercise_execution_id) ?? [];
    entries.push(s);
    byExecution.set(s.exercise_execution_id, entries);
  }
  const past = args.workoutSessions
    .filter(
      (s) =>
        s.id !== execution.session_id &&
        bySession.has(s.id) &&
        s.status === 'completed' &&
        (!current || Date.parse(s.started_at) < Date.parse(current.started_at)),
    )
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  const now = byExecution.get(execution.id) ?? [];
  const recent = past
    .slice(0, 2)
    .flatMap((session) =>
      bySession.get(session.id)!.flatMap((e) => byExecution.get(e.id) ?? []),
    );
  const safety = [...now, ...recent];
  if (safety.some(concern))
    return none(
      'Dor ou sinal de alerta recente. Interrompa o movimento e procure orientação profissional.',
    );
  const samples = [];
  for (const session of past) {
    if (session.override_type_applied) continue;
    const entries = bySession.get(session.id)!;
    // Repeated movements in one session are not independent evidence for a raise.
    if (entries.length !== 1) continue;
    const e = entries[0];
    if (e.encerramento?.tipo === 'antecipado') continue;
    const sets = (byExecution.get(e.id) ?? [])
      .filter(
        (s) => s.tipo_serie !== 'aquecimento' && s.status_serie === 'concluida',
      )
      .sort((a, b) => a.set_index - b.set_index);
    const minRequired = workIndex != null ? workIndex : 1;
    if (sets.length < Math.max(e.prescribed_sets, minRequired) || !sets.every(complete)) continue;
    const s =
      workIndex == null
        ? sets.find((row) => row.set_index === setIndex)
        : sets[workIndex - 1];
    if (!s || s.tipo_serie !== type || concern(s)) continue;
    const capacity = computeE1rmAdjustedRir(
      s.carga_kg,
      s.reps_feitas,
      Math.min(5, s.rir_real),
    );
    samples.push({
      s,
      capacity,
      ready:
        sets.some((row) => row.tipo_serie === 'trabalho') &&
        sets.every((row) => growthReady(row, e)) &&
        s.reps_feitas >= repsMax &&
        s.rir_real >= rirMin,
    });
    if (samples.length === 4) break;
  }
  if (!samples.length)
    return none('Ainda não há séries completas comparáveis.');
  const sessions = samples.length;
  const { s, capacity } = samples[0];
  const load = s.carga_kg;
  const suggest = (value: number, reason: string): LoadForecast => {
    // Round down to nearest 0.5 kg practical gym increment (fallback to 0.1 kg if delta < 0.5)
    const stepped = Math.floor(value * 2 + 1e-8) / 2;
    const kg =
      Math.abs(stepped - load) >= 0.5
        ? stepped
        : Math.floor(value * 10 + 1e-8) / 10;
    return { kg: kg > 0 ? kg : null, reason, sessions };
  };
  const keep = (reason: string): LoadForecast => ({
    kg: load,
    sessions,
    reason,
  });
  if (safety.some(pain))
    return keep('Sem aumento por registro recente de dor.');
  if (type !== 'trabalho')
    return keep('Última carga deste tipo de série, sem progressão automática.');
  // Weighted capacity across up to four matching sessions (newest first).
  const weights = [8, 4, 2, 1];
  const mean =
    samples.reduce((n, r, i) => n + r.capacity * weights[i], 0) /
    weights.slice(0, sessions).reduce((a, b) => a + b);
  const projected = Math.min(mean, capacity) / (1 + (repsMin + rirMin) / 30);
  const technique =
    s.observacao_padrao === 'falha_tecnica' ||
    s.amplitude_rom === 'comprometida' ||
    s.amplitude_rom === 'parcial';
  if (
    technique ||
    s.fadiga_alta_serie ||
    s.reps_feitas < repsMin ||
    s.rir_real < rirMin ||
    now.some(difficulty)
  ) {
    return suggest(
      Math.max(load * 0.9, Math.min(load * 0.95, projected)),
      technique
        ? 'Redução por dificuldade técnica ou amplitude limitada.'
        : 'Redução por fadiga, dificuldade ou esforço acima da meta.',
    );
  }
  if (projected < load * 0.98)
    return suggest(
      Math.max(load * 0.9, projected),
      'Ajuste ao desempenho recente e à meta de repetições.',
    );
  if (safety.some(difficulty))
    return keep('Mantenha a carga após dificuldade ou fadiga recente.');
  if (
    sessions < 2 ||
    !samples.slice(0, 2).every((r) => r.ready && r.s.carga_kg === load) ||
    capacity < mean * 0.98
  )
    return keep(
      'Repita a carga até confirmar a meta com boa execução em duas sessões.',
    );
  const increment = s.observacao_padrao === 'facil' ? 0.05 : 0.025;
  const next = Math.min(load * (1 + increment), projected);
  if (next < load + 0.1)
    return keep('Mantenha a carga para respeitar a reserva de repetições.');
  return suggest(
    next,
    s.observacao_padrao === 'facil'
      ? 'Duas sessões na meta e última série fácil.'
      : 'Duas sessões na meta, com amplitude completa.',
  );
}

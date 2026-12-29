import type {
  WorkoutSessionLog,
  ExerciseExecutionLog,
  SetLog,
} from '../types/logs';

type Session = Pick<WorkoutSessionLog, 'id' | 'date' | 'started_at'>;
type Execution = Pick<
  ExerciseExecutionLog,
  | 'id'
  | 'session_id'
  | 'exercicio_id'
  | 'substituted_exercicio_id'
  | 'concluido_direto'
  | 'encerramento'
>;
type Series = Pick<
  SetLog,
  | 'id'
  | 'exercise_execution_id'
  | 'set_index'
  | 'carga_kg'
  | 'reps_feitas'
  | 'status_serie'
  | 'tipo_serie'
>;
export type ExerciseVisit = {
  session: Session;
  entries: { execution: Execution; sets: Series[] }[];
};

export function exerciseHistory(
  id: string,
  sessions: readonly Session[],
  executions: readonly Execution[],
  logs: readonly Series[],
): ExerciseVisit[] {
  const matching = executions.filter(
    (e) => (e.substituted_exercicio_id ?? e.exercicio_id) === id,
  );
  const byExecution = new Map<string, Series[]>(
    matching.map((e) => [e.id, []]),
  );
  for (const set of logs) byExecution.get(set.exercise_execution_id)?.push(set);
  const bySession = new Map<string, ExerciseVisit['entries']>();
  for (const execution of matching) {
    const sets = byExecution.get(execution.id)!;
    if (!sets.length && !execution.concluido_direto && !execution.encerramento)
      continue;
    const entries = bySession.get(execution.session_id) ?? [];
    entries.push({
      execution,
      sets: sets.sort((a, b) => a.set_index - b.set_index),
    });
    bySession.set(execution.session_id, entries);
  }
  return sessions
    .flatMap((session) => {
      const entries = bySession.get(session.id);
      return entries ? [{ session, entries }] : [];
    })
    .sort(
      (a, b) =>
        b.session.date.localeCompare(a.session.date) ||
        b.session.started_at.localeCompare(a.session.started_at),
    );
}

// A record always keeps the paired load/repetitions from one observed set.
export type BestSet = { session: Session; set: Series; value: number };
export function exerciseBests(visits: readonly ExerciseVisit[]) {
  const load: BestSet[] = [],
    reps: BestSet[] = [];
  for (const { session, entries } of visits) {
    let heavy: BestSet | undefined, most: BestSet | undefined;
    for (const { sets } of entries)
      for (const set of sets) {
        if (
          set.tipo_serie !== 'trabalho' ||
          set.status_serie === 'pulada' ||
          set.reps_feitas === null ||
          set.reps_feitas <= 0
        )
          continue;
        if (!most || set.reps_feitas > most.value)
          most = { session, set, value: set.reps_feitas };
        if (
          set.carga_kg !== null &&
          set.carga_kg > 0 &&
          (!heavy || set.carga_kg > heavy.value)
        )
          heavy = { session, set, value: set.carga_kg };
      }
    if (heavy) load.push(heavy);
    if (most) reps.push(most);
  }
  function summary(points: BestSet[]) {
    const best = points.reduce<BestSet | null>(
      (top, item) => (!top || item.value > top.value ? item : top),
      null,
    );
    return { best, points: points.slice(0, 8).reverse() };
  }
  return { load: summary(load), reps: summary(reps) };
}

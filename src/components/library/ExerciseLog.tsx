import { useState, useMemo } from 'react';
import { useBayGymStore } from '@/state/useBayGymStore';
import { exerciseHistory } from '@/core/engine/exerciseHistory';

const kinds = {
  aquecimento: 'Aquecimento',
  calibracao: 'Calibração',
  trabalho: 'Trabalho',
};
const dates = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const numbers = new Intl.NumberFormat('pt-BR');
export function ExerciseLog({ id }: { id: string }) {
  const sessions = useBayGymStore((s) => s.workoutSessions);
  const executions = useBayGymStore((s) => s.exerciseExecutions);
  const sets = useBayGymStore((s) => s.setLogs);
  const visits = useMemo(
    () => exerciseHistory(id, sessions, executions, sets),
    [id, sessions, executions, sets],
  );
  const [limit, show] = useState(5);
  return (
    <section className="library-log" aria-label="Histórico do exercício">
      <h3>Seu histórico</h3>
      {!visits.length && (
        <p>Aqui você verá as séries que registrar neste exercício.</p>
      )}
      {visits.slice(0, limit).map(({ session, entries }) => (
        <article key={session.id}>
          <h4>
            <time dateTime={session.date}>
              {dates.format(new Date(session.date))}
            </time>
          </h4>
          {entries.map(({ execution: e, sets: rows }) => (
            <div key={e.id}>
              {e.concluido_direto && <p>Conclusão direta</p>}
              {e.encerramento?.tipo === 'antecipado' && (
                <p>Encerrado antecipadamente</p>
              )}
              {rows.map((set) => (
                <div className="library-set" key={set.id}>
                  <span>
                    {set.set_index} · {kinds[set.tipo_serie]}
                    {set.status_serie === 'extra' ? ' extra' : ''}
                  </span>
                  <strong>
                    {set.status_serie === 'pulada'
                      ? 'Pulada'
                      : [
                          set.carga_kg === null
                            ? null
                            : numbers.format(set.carga_kg) + ' kg',
                          set.reps_feitas === null
                            ? null
                            : set.reps_feitas +
                              (set.reps_feitas === 1
                                ? ' repetição'
                                : ' repetições'),
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Sem valores'}
                  </strong>
                </div>
              ))}
            </div>
          ))}
        </article>
      ))}
      {limit < visits.length && (
        <button
          type="button"
          className="library-back"
          onClick={() => show(limit + 5)}
        >
          Ver mais treinos
        </button>
      )}
    </section>
  );
}

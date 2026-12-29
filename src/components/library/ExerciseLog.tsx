import { useState, useMemo } from 'react';
import { useBayGymStore } from '@/state/useBayGymStore';
import {
  exerciseHistory,
  exerciseBests,
  type ExerciseVisit,
  type BestSet,
} from '@/core/engine/exerciseHistory';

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
      <Progress visits={visits} />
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

function performanceText({ set }: BestSet) {
  return [
    set.carga_kg === null || set.carga_kg === 0
      ? null
      : numbers.format(set.carga_kg) + ' kg',
    set.reps_feitas + (set.reps_feitas === 1 ? ' repetição' : ' repetições'),
  ]
    .filter(Boolean)
    .join(' · ');
}
function Progress({ visits }: { visits: ExerciseVisit[] }) {
  const summary = useMemo(() => exerciseBests(visits), [visits]);
  const [metric, choose] = useState<'load' | 'reps'>('load');
  const mode = summary.load.best ? metric : 'reps';
  const { points, best } = summary[mode];
  const [id, pick] = useState('');
  if (!best) return null;
  const active =
    points.find((p) => p.session.id === id) ?? points[points.length - 1];
  const peak = Math.max(...points.map((p) => p.value));
  return (
    <article className="library-progress" data-direct-selection="">
      <h3>Recordes pessoais</h3>
      <div className="library-records">
        {(['load', 'reps'] as const).map((key) => {
          const top = summary[key].best;
          return (
            top && (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => {
                  choose(key);
                  pick('');
                }}
              >
                {key === 'load' ? 'Maior carga' : 'Mais repetições'}
                <strong>
                  {numbers.format(top.value)}
                  {key === 'load' ? ' kg' : ''}
                </strong>
                <small>{dates.format(new Date(top.session.date))}</small>
              </button>
            )
          );
        })}
      </div>
      <p>Somente séries de trabalho realizadas.</p>
      {points.length > 1 ? (
        <>
          <h4>
            {mode === 'load' ? 'Maior carga' : 'Mais repetições'} por treino
          </h4>
          <div className="library-bars">
            {points.map((point) => (
              <button
                key={point.session.id}
                type="button"
                aria-pressed={active === point}
                aria-label={
                  dates.format(new Date(point.session.date)) +
                  ' · ' +
                  performanceText(point)
                }
                onClick={() => pick(point.session.id)}
              >
                <span
                  style={{
                    height: Math.max(4, (100 * point.value) / peak) + '%',
                  }}
                />
              </button>
            ))}
          </div>
        </>
      ) : null}
      <output aria-live="polite">
        {dates.format(new Date(active.session.date))} ·{' '}
        {performanceText(active)}
      </output>
    </article>
  );
}

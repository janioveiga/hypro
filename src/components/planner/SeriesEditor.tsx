import { Plus, Trash2 } from 'lucide-react';
import { Choice } from '../Choice';
import type { IndividualSet, PrescribedExercise } from '@/core/types/protocol';
import { setLabels } from '@/core/types/logs';
import './seriesEditor.css';

type Props = {
  exercise: PrescribedExercise;
  update: (edit: (ex: PrescribedExercise) => void) => void;
};

function fromDefaults(ex: PrescribedExercise): IndividualSet {
  return {
    tipo_serie: 'trabalho',
    reps_alvo: ex.reps_alvo_min,
    rir_alvo: Math.min(5, ex.rir_alvo_min),
    carga_alvo_kg: null,
    descanso_seg: Math.round(((ex.descanso_min_seg ?? ex.descanso_alvo_seg) +
      (ex.descanso_max_seg ?? ex.descanso_alvo_seg)) / 2),
  };
}

function Field({
  label,
  value,
  onChange,
  min,
  max,
  optional = false,
  disabled = false,
}: {
  label: string;
  value: number | null;
  onChange: (n: number) => void;
  min: number;
  max?: number;
  optional?: boolean;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        className="bay-input"
        inputMode={optional ? 'decimal' : 'numeric'}
        step={optional ? 'any' : 1}
        min={min}
        max={max}
        required={!optional}
        disabled={disabled}
        placeholder={optional ? 'Opcional' : undefined}
        value={value !== null && Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function SeriesEditor({ exercise, update }: Props) {
  const rows = exercise.series_personalizadas;
  function customize() {
    if (
      rows &&
      !window.confirm(
        'Voltar ao padrão do exercício e descartar as metas individuais deste rascunho?',
      )
    )
      return;
    update((ex) => {
      if (rows) {
        ex.series_validas_base = rows.length;
        delete ex.series_personalizadas;
      } else {
        ex.series_personalizadas = Array.from(
          { length: ex.series_validas_base },
          () => fromDefaults(ex),
        );
      }
    });
  }
  const ready =
    Number.isSafeInteger(exercise.series_validas_base) &&
    exercise.series_validas_base > 0 &&
    exercise.series_validas_base <= 100;
  return (
    <div className="series-plan">
      <button
        type="button"
        className="bay-btn bay-btn-soft"
        aria-pressed={!!rows}
        onClick={customize}
        disabled={!rows && !ready}
      >
        {rows ? 'Voltar às séries iguais' : 'Personalizar séries'}
      </button>
      {!rows && !ready && <p>Para personalizar, informe de 1 a 100 séries.</p>}
      <details className="series-target">
        <summary>
          Aquecimentos · {exercise.series_aquecimento_sugeridas.length}
        </summary>
        <p>
          Use uma porcentagem da carga de trabalho. O aquecimento não conta como
          série válida.
        </p>
        {exercise.series_aquecimento_sugeridas.map((warmup, i) => (
          <fieldset key={i}>
            <legend>Aquecimento {i + 1}</legend>
            <div className="series-fields">
              <Field
                label="Carga (%)"
                value={warmup.pct_carga_trabalho}
                min={0}
                onChange={(n) =>
                  update((ex) => {
                    ex.series_aquecimento_sugeridas[i].pct_carga_trabalho = n;
                  })
                }
              />
              <label>
                Repetições
                <input
                  className="bay-input"
                  required
                  value={warmup.reps}
                  onChange={(event) => {
                    const text = event.target.value;
                    update((ex) => {
                      ex.series_aquecimento_sugeridas[i].reps = text;
                    });
                  }}
                />
              </label>
              <Field
                label="Descanso (s)"
                min={0}
                value={warmup.descanso_seg}
                onChange={(n) =>
                  update((ex) => {
                    ex.series_aquecimento_sugeridas[i].descanso_seg = n;
                  })
                }
              />
              <button
                type="button"
                aria-label={'Remover aquecimento ' + (i + 1)}
                className="bay-btn bay-btn-soft"
                onClick={() =>
                  update((ex) => ex.series_aquecimento_sugeridas.splice(i, 1))
                }
              >
                <Trash2 size={16} />
                Remover
              </button>
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          className="bay-btn bay-btn-soft"
          onClick={() =>
            update((ex) =>
              ex.series_aquecimento_sugeridas.push({
                reps: '8',
                pct_carga_trabalho: 60,
                descanso_seg: 60,
              }),
            )
          }
        >
          <Plus size={16} />
          Adicionar aquecimento
        </button>
      </details>
      {rows?.map((row, index) => {
        function edit(patch: Partial<IndividualSet>) {
          update((ex) =>
            Object.assign(ex.series_personalizadas![index], patch),
          );
        }
        return (
          <details key={index} className="series-target">
            <summary>
              Série {index + 1} ·{' '}
              {row.tipo_serie === 'trabalho'
                ? 'Válida'
                : setLabels[row.tipo_serie]}
            </summary>
            <label>
              Tipo de série
              <Choice
                value={row.tipo_serie}
                aria-label={'Tipo da série ' + (index + 1)}
                onChange={(e) => {
                  const tipo_serie = e.target
                    .value as IndividualSet['tipo_serie'];
                  edit({
                    tipo_serie,
                    rir_alvo:
                      tipo_serie === 'ate_falha'
                        ? 0
                        : row.tipo_serie === 'ate_falha'
                          ? Math.min(5, exercise.rir_alvo_min)
                          : row.rir_alvo,
                  });
                }}
              >
                <option value="trabalho">Válida</option>
                <option value="drop_set">Drop set</option>
                <option value="ate_falha">Até a falha</option>
              </Choice>
            </label>
            {row.tipo_serie === 'drop_set' && (
              <p>
                Reduza a carga durante a série. Registre a carga inicial e o
                total de repetições uma única vez.
              </p>
            )}
            {row.tipo_serie === 'ate_falha' && (
              <p>
                A meta é terminar sem repetições em reserva. Registre o esforço
                que realmente fez.
              </p>
            )}
            <div className="series-fields">
              <Field
                label="Carga (kg)"
                value={row.carga_alvo_kg}
                min={0}
                optional
                onChange={(n) =>
                  edit({ carga_alvo_kg: Number.isNaN(n) ? null : n })
                }
              />
              <Field
                label="Repetições"
                value={row.reps_alvo}
                min={1}
                max={100}
                onChange={(n) => edit({ reps_alvo: n })}
              />
              <Field
                label="Em reserva"
                value={row.rir_alvo}
                min={0}
                max={5}
                disabled={row.tipo_serie === 'ate_falha'}
                onChange={(n) => edit({ rir_alvo: n })}
              />
              <Field
                label="Descanso (s)"
                value={row.descanso_seg}
                min={30}
                onChange={(n) => edit({ descanso_seg: n })}
              />
            </div>
            {rows.length > 1 && (
              <button
                type="button"
                className="bay-btn bay-btn-soft"
                onClick={() =>
                  update((ex) => ex.series_personalizadas!.splice(index, 1))
                }
              >
                <Trash2 size={16} />
                Remover série {index + 1}
              </button>
            )}
          </details>
        );
      })}
      {rows && rows.length < 100 && (
        <button
          type="button"
          className="bay-btn bay-btn-soft"
          onClick={() =>
            update((ex) => ex.series_personalizadas!.push(fromDefaults(ex)))
          }
        >
          <Plus size={16} />
          Adicionar série válida
        </button>
      )}
    </div>
  );
}

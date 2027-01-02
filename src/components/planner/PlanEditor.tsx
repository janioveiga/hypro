import { SeriesEditor } from './SeriesEditor';
import {Choice} from '@/components/Choice';
import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { EXERCISE_CATALOG } from '@/core/catalog/exerciseCatalog';
import {
  ACTIVITY_LEVELS,
  createManualExercise,
  createManualPlanDraft,
  estimateManualTargets,
  finalizeManualPlan,
  getManualRestRange,
} from '@/core/engine/manualPlan';
import type { UserProfile } from '@/core/types/logs';
import { getTodayIsoLocal } from '@/core/utils/timeAndId';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type PlanoAtivo,
  type PrescribedWorkoutSession,
} from '@/core/types/protocol';

const DAY_NAMES: Record<DayOfWeek, string> = {
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo',
};

const NUTRITION_FIELDS = [
  ['calorias_kcal', 'Energia (quilocalorias)', 1000],
  ['proteina_g', 'Proteínas (gramas)', 40],
  ['carboidrato_g', 'Carboidratos (gramas)', 0],
  ['gordura_g', 'Gorduras (gramas)', 20],
  ['fibras_g', 'Fibras (gramas)', 10],
] as const;

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
}) {
  return (
    <label className="block space-y-1 text-sm font-semibold">
      <span>{label}</span>
      <input
        className="bay-input w-full"
        type="number"
        required
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function PlanEditor({
  profile,
  plan,
  onSave,
}: {
  profile: UserProfile;
  plan: PlanoAtivo | null;
  onSave: (plan: PlanoAtivo) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() =>
    createManualPlanDraft(profile, plan, getTodayIsoLocal())
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activityIndex, setActivityIndex] = useState(0);
  const [estimateApplied, setEstimateApplied] = useState(false);
  const estimation = estimateManualTargets(profile, ACTIVITY_LEVELS[activityIndex]);
  const daily = draft.mesociclo_ativo.metas_diarias_e_por_serie;
  const blocked = new Set(
    draft.estado_controle.exercicios_bloqueados.map((entry) => entry.exercicio_id)
  );

  function update(edit: (next: typeof daily) => void) {
    setDraft((current) => {
      const next = structuredClone(current);
      edit(next.mesociclo_ativo.metas_diarias_e_por_serie);
      return next;
    });
    setError(null);
  }

  function updateSession(id: string, edit: (session: PrescribedWorkoutSession) => void) {
    update((next) => {
      const session = next.sessoes_treino.find((item) => item.sessao_id === id);
      if (session) edit(session);
    });
  }

  async function save() {
    if (saving) return;
    if (daily.sessoes_treino.some((t) => !t.exercicios.length || !t.nome.trim())) {
      setError(
        'Escolha um nome e pelo menos um exercício para cada treino ou remova o treino vazio.'
      );
      return;
    }
    if (
      plan &&
      plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.some(
        (old) => !daily.sessoes_treino.some((item) => old.sessao_id === item.sessao_id)
      ) &&
      !window.confirm(
        'Alguns treinos sairão da divisão semanal. O histórico será preservado. Deseja salvar?'
      )
    )
      return;
    setSaving(true);
    setError(null);
    try {
      await onSave(finalizeManualPlan(draft));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o plano.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="plan-editor space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <section
        className="rounded-2xl bg-white border border-blue-100 p-4 space-y-3"
        aria-label="Divisão semanal"
      >
        <h2 className="text-lg font-bold text-[var(--brand)]">Divisão semanal</h2>
        {DAYS_OF_WEEK.filter((day) => profile.disponibilidade_dias_semana_lista.includes(day)).map(
          (day) => {
            const maxMinutes = profile.duracao_por_dia_min?.[day] ?? profile.duracao_sessao_min.max;
            const sessions = daily.sessoes_treino.filter((session) => session.dia_semana === day);
            return (
              <details key={day} className="rounded-xl border border-slate-200 p-3 space-y-3">
                <summary className="cursor-pointer font-bold">
                  {DAY_NAMES[day]}{' '}
                  <span className="font-normal text-slate-600">
                    ·{' '}
                    {sessions.length
                      ? sessions.map((session) => session.nome).join(', ')
                      : 'Descanso'}
                  </span>
                </summary>
                {sessions.map((session) => (
                  <div key={session.sessao_id} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1 text-sm font-semibold">
                        <span>Nome do treino</span>
                        <input
                          className="bay-input w-full"
                          value={session.nome}
                          onChange={(event) =>
                            updateSession(session.sessao_id, (item) => {
                              item.nome = event.target.value;
                            })
                          }
                        />
                      </label>
                      <NumberField
                        label={`Duração (até ${maxMinutes} minutos)`}
                        min={15}
                        value={session.duracao_alvo_min}
                        onChange={(value) =>
                          updateSession(session.sessao_id, (item) => {
                            item.duracao_alvo_min = value;
                          })
                        }
                      />
                    </div>
                    {session.exercicios.map((exercise, index) => (
                      <div
                        key={exercise.exercicio_id}
                        className="rounded-lg bg-slate-50 p-2 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold">{exercise.nome}</p>
                          <button
                            type="button"
                            aria-label={`Remover ${exercise.nome}`}
                            className="bay-btn bay-btn-soft"
                            onClick={() =>
                              updateSession(session.sessao_id, (item) => {
                                item.exercicios.splice(index, 1);
                              })
                            }
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                        {!exercise.series_personalizadas && <>
                        <div className="grid grid-cols-3 gap-2 items-end">
                          {(
                            [
                              ['series_validas_base', 'Séries'],
                              ['reps_alvo_min', 'Repetições mínimas'],
                              ['reps_alvo_max', 'Repetições máximas'],
                            ] as const
                          ).map(([field, label]) => (
                            <NumberField
                              key={field}
                              label={label}
                              min={1}
                              value={exercise[field]}
                              onChange={(value) =>
                                updateSession(session.sessao_id, (item) => {
                                  item.exercicios[index][field] = value;
                                })
                              }
                            />
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {([
                            ['descanso_min_seg', 'Descanso mínimo (segundos)', getManualRestRange(exercise).min],
                            ['descanso_max_seg', 'Descanso máximo (segundos)', getManualRestRange(exercise).max],
                          ] as const).map(([field, label, current]) => (
                            <NumberField key={field} label={label} min={30} value={current}
                              onChange={(value) => updateSession(session.sessao_id, (item) => {
                                item.exercicios[index][field] = value;
                              })} />
                          ))}
                        </div>
                        </>}
                        <SeriesEditor exercise={exercise} update={edit => updateSession(session.sessao_id, session => edit(session.exercicios[index]))}/>
                      </div>
                    ))}
                    <label className="block space-y-1 text-sm font-semibold">
                      <span>Adicionar exercício</span>
                      <Choice
                        className="bay-input w-full"
                        value=""
                        onChange={(event) => {
                          const id = event.currentTarget.value;
                          if (id)
                            updateSession(session.sessao_id, (item) => {
                              item.exercicios.push(
                                createManualExercise(id, item.exercicios.length + 1)
                              );
                            });
                        }}
                      >
                        <option value="">Escolha no catálogo</option>
                        {EXERCISE_CATALOG.filter(
                          (exercise) =>
                            !blocked.has(exercise.exercicio_id) &&
                            !session.exercicios.some(
                              (item) => item.exercicio_id === exercise.exercicio_id
                            )
                        ).map((exercise) => (
                          <option key={exercise.exercicio_id} value={exercise.exercicio_id}>
                            {exercise.nome}
                          </option>
                        ))}
                      </Choice>
                    </label>
                    <button
                      type="button"
                      className="bay-btn bay-btn-soft text-sm"
                      onClick={() =>
                        update((next) => {
                          next.sessoes_treino = next.sessoes_treino.filter(
                            (item) => item.sessao_id !== session.sessao_id
                          );
                        })
                      }
                    >
                      Remover treino
                    </button>
                  </div>
                ))}
                {sessions.length === 0 && (
                  <button
                    type="button"
                    className="bay-btn bay-btn-soft text-sm"
                    onClick={() =>
                      update((next) => {
                        let sessionId = `manual_${day}`;
                        while (
                          next.sessoes_treino.some((session) => session.sessao_id === sessionId)
                        )
                          sessionId += '_';
                        next.sessoes_treino.push({
                          sessao_id: sessionId,
                          nome: `Treino de ${DAY_NAMES[day].toLowerCase()}`,
                          dia_semana: day,
                          duracao_alvo_min: maxMinutes,
                          exercicios: [],
                        });
                      })
                    }
                  >
                    <Plus size={16} /> Adicionar treino
                  </button>
                )}
              </details>
            );
          }
        )}
      </section>
      <section
        className="rounded-2xl bg-white border border-blue-100 p-4 space-y-3"
        aria-label="Metas"
      >
        <h2 className="text-lg font-bold text-[var(--brand)]">Metas</h2>
        {!plan && !estimateApplied && (
          <p className="text-sm text-slate-600">
            Os valores iniciais são exemplos. Personalize as metas antes de salvar.
          </p>
        )}
        <details className="rounded-xl border border-blue-100 p-3 space-y-3">
          <summary className="cursor-pointer font-semibold text-[var(--brand)]">
            Calcular metas estimadas
          </summary>
          <details className="rounded-lg bg-slate-50 p-3 text-sm leading-relaxed">
            <summary className="cursor-pointer font-semibold">Como calculamos as metas?</summary>
            <p className="mt-2">
              A fórmula de Mifflin–St Jeor usa idade, altura, peso e sexo para estimar o gasto em
              repouso. O nível de atividade ajusta o resultado para estimar as calorias de
              manutenção do peso. A estimativa usa 1,6 grama de proteína por quilo, 25% da energia
              em gorduras, o restante em carboidratos, 14 gramas de fibras por mil quilocalorias e
              30 mililitros de água por quilo.
            </p>
          </details>
          <label className="block space-y-1 text-sm font-semibold">
            <span>Nível de atividade habitual</span>
            <Choice
              className="bay-input w-full"
              value={activityIndex}
              onChange={(event) => {
                setActivityIndex(Number(event.currentTarget.value));
                setEstimateApplied(false);
              }}
            >
              {ACTIVITY_LEVELS.map((level, index) => (
                <option key={level.factor} value={index}>
                  {level.label}
                </option>
              ))}
            </Choice>
          </label>
          {estimation && (
            <dl className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-2">
              {([
                ['Gasto em repouso', `${estimation.resting} quilocalorias`],
                ['Gasto de manutenção', `${estimation.calories} quilocalorias`],
                ['Proteínas', `${estimation.nutrition.proteina_g} gramas`],
                ['Gorduras', `${estimation.nutrition.gordura_g} gramas`],
                ['Carboidratos', `${estimation.nutrition.carboidrato_g} gramas`],
                ['Fibras', `${estimation.nutrition.fibras_g} gramas`],
                ['Água', `${estimation.water} mililitros`],
              ]).map(([label, value]) => (
                <div key={label} className="space-y-1">
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {estimation ? (
            <button
              type="button"
              className="bay-btn bay-btn-soft text-sm"
              onClick={() => {
                update((next) => {
                  Object.assign(next.nutricao_diaria, estimation.nutrition);
                  next.hidratacao_meta_ml = estimation.water;
                });
                setEstimateApplied(true);
              }}
            >
              Aplicar estimativa de {estimation.calories} quilocalorias
            </button>
          ) : (
            <p className="text-sm text-slate-600">
              A fórmula requer perfil adulto, peso, altura e um dos dois coeficientes de sexo da
              equação. Se faltarem dados ou o cálculo ficar fora da faixa do aplicativo, personalize
              as metas manualmente.
            </p>
          )}
          {estimateApplied && (
            <p className="text-sm" role="status">
              Estimativa aplicada ao formulário.
            </p>
          )}
        </details>
        <details open className="rounded-xl border border-blue-100 p-3">
          <summary className="cursor-pointer font-semibold text-[var(--brand)]">
            Alimentação, água e sono
          </summary>
          <div className="grid grid-cols-2 gap-3 pt-3">
            {NUTRITION_FIELDS.map(([field, label, min]) => (
              <NumberField
                key={field}
                label={label}
                min={min}
                value={daily.nutricao_diaria[field]}
                onChange={(value) =>
                  update((next) => {
                    next.nutricao_diaria[field] = value;
                  })
                }
              />
            ))}
            <NumberField
              label="Água (mililitros)"
              min={1000}
              value={daily.hidratacao_meta_ml}
              onChange={(value) =>
                update((next) => {
                  next.hidratacao_meta_ml = value;
                })
              }
            />
            <NumberField
              label="Sono mínimo (horas)"
              step={0.5}
              value={daily.sono_horas_meta.min}
              onChange={(value) =>
                update((next) => {
                  next.sono_horas_meta.min = value;
                })
              }
            />
            <NumberField
              label="Sono ideal (horas)"
              step={0.5}
              value={daily.sono_horas_meta.ideal}
              onChange={(value) =>
                update((next) => {
                  next.sono_horas_meta.ideal = value;
                })
              }
            />
          </div>
          <div className="pt-3 space-y-3 border-t border-slate-200 mt-3">
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={daily.nutricao_diaria.diferenciar_dia_treino_descanso}
                onChange={(e) => {
                  const checked = e.target.checked;
                  update((next) => {
                    next.nutricao_diaria.diferenciar_dia_treino_descanso = checked;
                    if (checked && !next.nutricao_diaria.metas_dia_descanso) {
                      const base = next.nutricao_diaria;
                      const restCarb = Math.max(0, Math.round(base.carboidrato_g * 0.8));
                      const restKcal = Math.max(
                        1000,
                        Math.round(base.proteina_g * 4 + restCarb * 4 + base.gordura_g * 9)
                      );
                      next.nutricao_diaria.metas_dia_descanso = {
                        calorias_kcal: restKcal,
                        proteina_g: base.proteina_g,
                        carboidrato_g: restCarb,
                        gordura_g: base.gordura_g,
                        fibras_g: base.fibras_g,
                      };
                    }
                  });
                }}
                className="w-5 h-5 accent-[#E63946]"
              />
              Diferenciar metas de dia de treino e dia de descanso
            </label>
            {daily.nutricao_diaria.diferenciar_dia_treino_descanso &&
              daily.nutricao_diaria.metas_dia_descanso && (
                <div className="rounded-xl bg-slate-50 p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-600 uppercase">
                    Metas em dias de descanso
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {NUTRITION_FIELDS.map(([field, label, min]) => (
                      <NumberField
                        key={`rest_${field}`}
                        label={`${label} (descanso)`}
                        min={min}
                        value={daily.nutricao_diaria.metas_dia_descanso![field]}
                        onChange={(value) =>
                          update((next) => {
                            if (next.nutricao_diaria.metas_dia_descanso) {
                              next.nutricao_diaria.metas_dia_descanso[field] = value;
                            }
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
            <label className="block space-y-1 text-sm font-semibold">
              <span>Observação nutricional (opcional)</span>
              <input
                type="text"
                className="bay-input w-full"
                value={daily.nutricao_diaria.observacao ?? ''}
                placeholder="Ex: Priorizar carboidrato antes e após o treino"
                onChange={(e) =>
                  update((next) => {
                    const val = e.target.value;
                    if (val.trim()) next.nutricao_diaria.observacao = val;
                    else delete next.nutricao_diaria.observacao;
                  })
                }
              />
            </label>
          </div>
        </details>
        <details className="rounded-xl border border-blue-100 p-3">
          <summary className="cursor-pointer font-semibold text-[var(--brand)]">Cardio</summary>
          <div className="grid grid-cols-2 gap-3 pt-3">
            <NumberField
              label="Sessões de cardio por semana"
              value={daily.cardio_prescricao.frequencia_semanal}
              onChange={(value) =>
                update((next) => {
                  next.cardio_prescricao.frequencia_semanal = value;
                  next.cardio_prescricao.dias_sugeridos = null;
                })
              }
            />
            <NumberField
              label="Duração do cardio (minutos)"
              value={daily.cardio_prescricao.duracao_sessao_min}
              onChange={(value) =>
                update((next) => {
                  next.cardio_prescricao.duracao_sessao_min = value;
                })
              }
            />
          </div>
        </details>
      </section>
      {error && (
        <p className="whitespace-pre-line text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="bay-btn bay-btn-primary w-full" disabled={saving}>
        <Save size={18} /> {saving ? 'Salvando…' : 'Salvar plano'}
      </button>
    </form>
  );
}

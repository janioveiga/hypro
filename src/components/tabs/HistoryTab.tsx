import { LibraryButton } from "../library/LibraryButton";
import { useShallow } from 'zustand/react/shallow';
import {Expand} from '@/components/Expand';
import { Choice as Picker } from '@/components/Choice';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, CalendarDays, Dumbbell, Pencil } from 'lucide-react';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { activityHistory } from '@/core/engine/energy';
import type { HistoryEdit } from '@/core/engine/history';
import type { CardioIntensity, DailyCheckinLog, RomRating } from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';
import { useBayGymStore } from '@/state/useBayGymStore';
import { CardioDistance, formatDistance, readDistance } from './CardioDistance';
import './HistoryTab.css';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const duration = (seconds: number | null) => seconds === null ? 'Sem registro'
  : seconds < 60 ? `${Math.round(seconds)} segundos` : `${numberFormat.format(seconds / 60)} minutos`;
const calories = (value: number | null) => value === null ? 'Sem estimativa'
  : `${Math.round(value)} calorias estimadas`;

function NumericField({ name, label, value, max, min = 0, step = 'any', optional = false }: {
  name: string; label: string; value: number | null; max?: number; min?: number; step?: number | 'any'; optional?: boolean;
}) {
  return <label>{label}<input name={name} type="number" min={min} max={max} step={step} defaultValue={value ?? ''} required={!optional} /></label>;
}

function Choice({ name, label, value, options }: {
  name: string; label: string; value: string; options: readonly (readonly [string, string])[];
}) {
  return <label>{label}<Picker name={name} defaultValue={value} aria-label={label}>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </Picker></label>;
}

const intensityOptions = [['Z2', 'Zona 2'], ['moderada', 'Moderada'], ['alta', 'Alta']] as const;
const statusLabels = { in_progress: 'Em andamento', completed: 'Concluído', abandoned: 'Interrompido' };
import { setRatings, type SetRating, setLabels as setLabel } from '@/core/types/logs';

function fieldsFor(edit: HistoryEdit) {
  switch (edit.kind) {
    case 'workout':
      return <NumericField name="duration" label="Duração em minutos" value={edit.record.tempo_total_treino_min} optional />;
    case 'set':
      return <>
        <NumericField name="load" label="Carga em quilogramas" value={edit.record.carga_kg} optional />
        <NumericField name="reps" label="Repetições feitas" value={edit.record.reps_feitas} step={1} optional />
        <NumericField name="reserve" label="Repetições em reserva" value={edit.record.rir_real} step={1} optional />
        <NumericField name="execution" label="Execução em segundos" value={edit.record.tempo_execucao_serie_seg} step={1} optional />
        <NumericField name="rest" label="Descanso em segundos" value={edit.record.descanso_real_seg} step={1} optional />
        <NumericField name="pain" label="Dor de 0 a 10" value={edit.record.dor_0_10} max={10} step={1} optional />
        <Choice name="range" label="Amplitude de movimento" value={edit.record.amplitude_rom ?? ''} options={[
          ['', 'Sem registro'], ['completa', 'Completa'], ['parcial', 'Parcial'], ['comprometida', 'Comprometida'],
        ]} />
        <Choice name="rating" label="Observação padrão" value={edit.record.observacao_padrao ?? ''} options={[['','Sem avaliação'], ...Object.entries(setRatings)]} />
        <label>Observação personalizada<textarea className="bay-input w-full" name="setNote" defaultValue={edit.record.observacao_personalizada ?? ''} /></label>
        <label className="history-checkbox"><input name="fatigue"  type="checkbox" defaultChecked={edit.record.fadiga_alta_serie} /> Muita fadiga</label>
      </>;
    case 'cardio':
      return <>
        <label>Modalidade<input name="modality" defaultValue={edit.record.modalidade} required /></label>
        <Choice name="intensity" label="Intensidade" value={edit.record.intensidade} options={intensityOptions} />
        <CardioDistance value={edit.record.distancia_km} />
        <NumericField name="duration" label="Duração sem prolongamento em segundos" value={edit.record.duracao_real_seg} min={1} step={1} />
        <NumericField name="extra" label="Prolongamento em segundos" value={edit.record.tempo_prolongado_seg} step={1} />
      </>;
    case 'water':
      return <NumericField name="amount" label="Água em mililitros" value={edit.record.agua_ml} step={1} />;
    case 'sleep':
      return <>
        <NumericField name="hours" label="Horas de sono" value={edit.record.horas_sono} max={24} />
        <NumericField name="quality" label="Qualidade do sono" value={edit.record.qualidade_sono} min={1} max={5} step={1} />
        <label>Observação<input name="note" defaultValue={edit.record.observacao ?? ''} /></label>
      </>;
    case 'meal':
      return <>
        <label>Refeição<input name="name" defaultValue={edit.record.nome_refeicao} required /></label>
        <NumericField name="calories" label="Calorias" value={edit.record.calorias_kcal} />
        <NumericField name="protein" label="Proteína em gramas" value={edit.record.proteina_g} />
        <NumericField name="carbs" label="Carboidratos em gramas" value={edit.record.carboidrato_g} />
        <NumericField name="fat" label="Gorduras em gramas" value={edit.record.gordura_g} />
        <NumericField name="fiber" label="Fibras em gramas" value={edit.record.fibras_g} />
      </>;
    case 'checkin':
      return <>
        <NumericField name="fatigue" label="Fadiga de 1 a 5" value={edit.record.fadiga_1_5} min={1} max={5} step={1} optional />
        <NumericField name="weight" label="Peso em quilogramas" value={edit.record.peso_jejum_kg} min={1} optional />
        <NumericField name="waist" label="Cintura em centímetros" value={edit.record.cintura_cm} min={1} optional />
        <Choice name="creatine" label="Creatina" value={String(edit.record.creatina_tomada ?? '')} options={[
          ['', 'Sem registro'], ['true', 'Tomada'], ['false', 'Não tomada'],
        ]} />
        <Choice name="exception" label="Imprevisto" value={edit.record.nota_excecao_tipo} options={[
          ['nenhuma', 'Nenhum'], ['doenca', 'Doença'], ['viagem', 'Viagem'], ['semana_atipica', 'Semana atípica'], ['outra', 'Outro'],
        ]} />
        <label>Observação<input name="note" defaultValue={edit.record.nota_excecao_texto ?? ''} /></label>
      </>;
  }
}

function applyForm(edit: HistoryEdit, form: FormData): HistoryEdit {
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const optional = (key: string) => text(key) === '' ? null : Number(text(key));
  const number = (key: string) => Number(text(key));
  switch (edit.kind) {
    case 'workout': return { ...edit, record: { ...edit.record, tempo_total_treino_min: optional('duration') } };
    case 'set': return { ...edit, record: {
      ...edit.record, carga_kg: optional('load'), reps_feitas: optional('reps'), rir_real: optional('reserve'),
      tempo_execucao_serie_seg: optional('execution'), descanso_real_seg: optional('rest'),
      observacao_padrao: (text('rating') || null) as SetRating | null,
      observacao_personalizada: text('setNote').trim() || null,
      dor_0_10: optional('pain'), amplitude_rom: (text('range') as RomRating) || null, fadiga_alta_serie: form.has('fatigue'),
    } };
    case 'cardio': return { ...edit, record: {
      ...edit.record, modalidade: text('modality'), intensidade: text('intensity') as CardioIntensity,
      distancia_km: readDistance(form), duracao_real_seg: number('duration'), tempo_prolongado_seg: number('extra'),
    } };
    case 'water': return { ...edit, record: { ...edit.record, agua_ml: number('amount') } };
    case 'sleep': return { ...edit, record: {
      ...edit.record, horas_sono: number('hours'), qualidade_sono: number('quality') as 1 | 2 | 3 | 4 | 5,
      observacao: text('note') || null,
    } };
    case 'meal': return { ...edit, record: {
      ...edit.record, nome_refeicao: text('name'), calorias_kcal: number('calories'), proteina_g: number('protein'),
      carboidrato_g: number('carbs'), gordura_g: number('fat'), fibras_g: number('fiber'),
    } };
    case 'checkin': return { ...edit, record: {
      ...edit.record, fadiga_1_5: optional('fatigue') as DailyCheckinLog['fadiga_1_5'],
      peso_jejum_kg: optional('weight'), cintura_cm: optional('waist'),
      creatina_tomada: text('creatine') ? text('creatine') === 'true' : null,
      nota_excecao_tipo: text('exception') as DailyCheckinLog['nota_excecao_tipo'], nota_excecao_texto: text('note') || null,
    } };
  }
}

function groupByDay<T>(items: readonly T[], date: (item:T) => string) {
  const groups = new Map<string,T[]>();
  for (const item of items) {
    const key = date(item).slice(0,10);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key,[item]);
  }
  return groups;
}

export default function HistoryTab() {
  const {
    todayIso, workoutSessions, exerciseExecutions, setLogs, allCardioLogs,
    allMealLogs, allHydrationLogs, recentSleepLogs, recentCheckins, userProfile, planVersions, editHistory,
    setActiveTab,
  } = useBayGymStore(useShallow(s => ({
    todayIso:s.todayIso,workoutSessions:s.workoutSessions,exerciseExecutions:s.exerciseExecutions,
    setLogs:s.setLogs,allCardioLogs:s.allCardioLogs,allMealLogs:s.allMealLogs,
    allHydrationLogs:s.allHydrationLogs,recentSleepLogs:s.recentSleepLogs,recentCheckins:s.recentCheckins,
    userProfile:s.userProfile,planVersions:s.planVersions,editHistory:s.editHistory,
    setActiveTab:s.setActiveTab,
  })));
  const [editing, setEditing] = useState<HistoryEdit | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);
  const initialWeight = userProfile?.peso_inicial_kg ?? null;
  const { workouts, cardios } = useMemo(
    () => activityHistory({ workoutSessions, exerciseExecutions, setLogs, allCardioLogs, recentCheckins, initialWeight }),
    [workoutSessions, exerciseExecutions, setLogs, allCardioLogs, recentCheckins, initialWeight]
  );
  const {dates, workoutsByDay, cardiosByDay, extrasByDay} = useMemo(() => {
    const workoutsByDay = groupByDay(workouts, w => w.session.date);
    const cardiosByDay = groupByDay(cardios, c => c.record.date);
    const extrasByDay = groupByDay<HistoryEdit>([
      ...allMealLogs.map(record => ({ kind: 'meal' as const, record })),
      ...allHydrationLogs.map(record => ({ kind: 'water' as const, record })),
      ...recentSleepLogs.map(record => ({ kind: 'sleep' as const, record })),
      ...recentCheckins.map(record => ({ kind: 'checkin' as const, record })),
    ], e => 'date' in e.record ? e.record.date : '');
    const dates = [...new Set([...workoutsByDay.keys(), ...cardiosByDay.keys(),
      ...extrasByDay.keys()])].sort().reverse();
    return { dates, workoutsByDay, cardiosByDay, extrasByDay };
  }, [workouts, cardios, allMealLogs, allHydrationLogs, recentSleepLogs, recentCheckins]);
  const total = (values: (number | null)[]) => values.some((value) => value !== null)
    ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
  const workoutTimes = workouts.map(({ timing }) => timing.seconds);
  const cardioTimes = cardios.map(({ seconds }) => seconds);
  const restTimes = workouts.map(({ timing }) => timing.restSeconds);
  const energy = [...workouts.map((entry) => entry.calories), ...cardios.map((entry) => entry.calories)];
  const workoutTotal = total(workoutTimes);
  const cardioTotal = total(cardioTimes);
  const workoutCount = workoutTimes.filter((time) => time !== null).length;
  const partialWorkout = workouts.some(({ timing }) => timing.partial);
  const energiesPartial = energy.some((entry) => entry === null) || partialWorkout;
  const summaryItems = [
    ['Tempo total de treino', duration(workoutTotal), partialWorkout ? 'Parcial' : workouts.some(({ timing }) => timing.estimated) ? 'Inclui estimativas' : ''],
    ['Tempo médio de treino', duration(workoutTotal === null ? null : workoutTotal / workoutCount), partialWorkout ? 'Parcial' : workouts.some(({ timing }) => timing.estimated) ? 'Inclui estimativas' : ''],
    ['Tempo total de cardio', duration(cardioTotal), ''],
    ['Tempo médio de cardio', duration(cardioTotal === null ? null : cardioTotal / cardioTimes.length), ''],
    ['Descanso registrado', duration(total(restTimes)), workouts.some(({ timing }) => timing.restPartial) ? 'Parcial' : ''],
    ['Gasto total', calories(total(energy)), energiesPartial ? 'Parcial' : ''],
  ];

  function edit(entry: HistoryEdit) {
    setError('');
    setEditing(entry);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setError('');
    try {
      await editHistory(applyForm(editing, new FormData(event.currentTarget)));
      setEditing(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o registro.');
    } finally {
      setSaving(false);
    }
  }

  const workoutTitlesByVersion = useMemo(() => {
    const byVersion = new Map<number, Map<string, string>>();
    for (const pv of planVersions) {
      try {
        const plan = JSON.parse(pv.plan_json) as PlanoAtivo;
        const sessions = new Map<string, string>();
        for (const s of plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino) {
          sessions.set(s.sessao_id, s.nome);
        }
        byVersion.set(pv.version, sessions);
      } catch {
        // Ignore corrupt historical plan_json entries
      }
    }
    return byVersion;
  }, [planVersions]);

  return (
    <div className="history-tab">
      <header className="library-entry"><h1 className="font-display"><CalendarDays size={24} /> Histórico</h1><LibraryButton /></header>
      {dates.length === 0 ? (
        <div className="history-empty history-card">
          <p className="font-bold">Ainda não há registros.</p>
          <p className="text-[var(--muted-ink)]">
            Comece o treino de hoje ou consulte os exercícios disponíveis na Biblioteca.
          </p>
          <div className="history-empty-actions">
            <button type="button" className="bay-btn bay-btn-primary" onClick={() => setActiveTab('treino')}>
              Ir para Hoje
            </button>
            <button type="button" className="bay-btn bay-btn-soft" onClick={() => setActiveTab('biblioteca')}>
              Abrir Biblioteca
            </button>
          </div>
        </div>
      ) : (
        <dl className="history-summary" aria-label="Resumo do histórico">
          {summaryItems.map(([label, value, note]) => <div key={label} className="history-card">
            <dt>{label}</dt><dd>{value}</dd>{note && <small>{note}</small>}
          </div>)}
        </dl>
      )}
      <Expand>{editing && (
        <form ref={editor} tabIndex={-1} key={editing.record.id} className="history-card history-editor" onSubmit={save} aria-label="Editar registro">
          <h2>Editar registro</h2>
          <div className="history-fields">{fieldsFor(editing)}</div>
          {error && <p role="alert">{error}</p>}
          <div className="history-actions">
            <button type="submit" className="history-primary" disabled={saving}>Salvar</button>
            <button type="button" disabled={saving} onClick={() => setEditing(null)}>Cancelar</button>
          </div>
        </form>
      )}</Expand>
      {dates.map((date) => (
        <section key={date} className="history-day">
          <h2>{date === todayIso ? 'Hoje · ' : ''}{dateFormat.format(new Date(date))}</h2>
          {workoutsByDay.get(date)?.map(({ session, executions, sets, timing, summary, calories: kcal }) => {
            const planTitle = workoutTitlesByVersion.get(session.plan_version)?.get(session.sessao_id) ?? null;
            return (
              <article className="history-card" key={session.id}>
                <div className="history-heading">
                  <h3><Dumbbell size={18} /> {planTitle ?? session.sessao_id ?? 'Treino'}</h3>
                  <EditButton label="Editar treino" onClick={() => edit({ kind: 'workout', record: session })} />
                </div>
                <p>{statusLabels[session.status]} · {duration(timing.seconds)}{timing.estimated && ' · Estimado'}{timing.partial && ' · Parcial'}</p>
                <p>{calories(kcal)} · Descanso {timing.restSeconds === null ? 'sem registro' : duration(timing.restSeconds)}{timing.restPartial && timing.restSeconds !== null && ' (parcial)'}</p>
                <p>{summary.verifiedSets} séries verificadas · {summary.unverifiedSets} séries não verificadas</p>
                {executions.length > 0 && <details>
                  <summary>Exercícios e séries</summary>
                  {[...executions].sort((a, b) => a.ordem_executada - b.ordem_executada).map((execution) => (
                    <details className="history-exercise" key={execution.id}>
                      <summary><h4>{getCatalogExercise(execution.substituted_exercicio_id ?? execution.exercicio_id)?.nome ?? execution.exercicio_id}</h4></summary>
                      {execution.concluido_direto && <p>Concluído diretamente</p>}
                      {execution.encerramento && <p>{execution.encerramento.tipo === 'concluido'
                        ? 'Exercício concluído' : 'Encerrado antecipadamente'}</p>}
                      {sets.filter((set) => set.exercise_execution_id === execution.id).sort((a, b) => a.set_index - b.set_index).map((set) => (
                        <div className="history-set" key={set.id}>
                          <div>
                            <strong>Série {set.set_index} · {setLabel[set.tipo_serie]}{set.status_serie === 'pulada' ? ' · Pulada' : set.status_serie === 'extra' ? ' · Extra' : ''}</strong>
                            <p>{set.carga_kg === null ? 'Sem carga registrada' : `${set.carga_kg} quilogramas`} · {set.reps_feitas ?? '—'} repetições</p>
                            {set.meta_individual && <p>Meta · {set.meta_individual.reps_alvo} repetições
                              {set.meta_individual.carga_alvo_kg !== null && ' com ' + set.meta_individual.carga_alvo_kg.toLocaleString('pt-BR') + ' kg'}
                              {' · '}{set.meta_individual.rir_alvo} em reserva · {set.meta_individual.descanso_seg} segundos de descanso</p>}
                            {set.observacao_padrao && <p>Avaliação · {setRatings[set.observacao_padrao]}</p>}
                            {set.observacao_personalizada && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{set.observacao_personalizada}</p>}
                            <p>Execução {duration(set.tempo_execucao_serie_seg).toLowerCase()} · Descanso {duration(set.descanso_real_seg).toLowerCase()}</p>
                          </div>
                          <EditButton label={`Editar série ${set.set_index}`} onClick={() => edit({ kind: 'set', record: set })} />
                        </div>
                      ))}
                    </details>
                  ))}
                </details>}
              </article>
            );
          })}
          {cardiosByDay.get(date)?.map(({ record, seconds, calories: kcal }) => (
            <article className="history-card" key={record.id}>
              <div className="history-heading"><h3><Activity size={18} /> {record.modalidade}</h3>
                <EditButton label="Editar cardio" onClick={() => edit({ kind: 'cardio', record })} />
              </div>
              <p>{duration(seconds)}{record.distancia_km != null && ' · ' + formatDistance(record.distancia_km)} · {calories(kcal)}</p>
              {record.origem_registro === 'manual' && <small>Registro manual</small>}
            </article>
          ))}
          {extrasByDay.get(date)?.map((entry) => (
            <article className="history-card history-heading" key={entry.record.id}>
              <p>{entry.kind === 'meal' ? entry.record.nome_refeicao
                : entry.kind === 'water' ? `Água · ${entry.record.agua_ml} mililitros`
                  : entry.kind === 'sleep' ? `Sono · ${entry.record.horas_sono} horas` : 'Autoavaliação'}</p>
              <EditButton label="Editar registro" onClick={() => edit(entry)} />
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="history-edit" aria-label={label} onClick={onClick}><Pencil size={16} aria-hidden="true" /></button>;
}

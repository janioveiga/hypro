import {Expand} from '@/components/Expand';
import { Choice as Picker } from '@/components/Choice';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, CalendarDays, Dumbbell, Pencil } from 'lucide-react';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import {
  estimateHistoryCalories, historyCardioEstimate, historyWorkoutTime, summarizeHistoryWorkout,
} from '@/core/engine/history';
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

function NumericField({ name, label, value, max, min = 0, step = 'any' }: {
  name: string; label: string; value: number | null; max?: number; min?: number; step?: number | 'any';
}) {
  return <label>{label}<input name={name} type="number" min={min} max={max} step={step} defaultValue={value ?? ''} required={value !== null} /></label>;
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
const setLabel = { aquecimento: 'Aquecimento', trabalho: 'Trabalho', calibracao: 'Calibração' };

function fieldsFor(edit: HistoryEdit) {
  switch (edit.kind) {
    case 'workout':
      return <NumericField name="duration" label="Duração em minutos" value={edit.record.tempo_total_treino_min} />;
    case 'set':
      return <>
        <NumericField name="load" label="Carga em quilogramas" value={edit.record.carga_kg} />
        <NumericField name="reps" label="Repetições feitas" value={edit.record.reps_feitas} step={1} />
        <NumericField name="reserve" label="Repetições em reserva" value={edit.record.rir_real} step={1} />
        <NumericField name="execution" label="Execução em segundos" value={edit.record.tempo_execucao_serie_seg} step={1} />
        <NumericField name="rest" label="Descanso em segundos" value={edit.record.descanso_real_seg} step={1} />
        <NumericField name="pain" label="Dor de 0 a 10" value={edit.record.dor_0_10} max={10} step={1} />
        <Choice name="range" label="Amplitude de movimento" value={edit.record.amplitude_rom ?? ''} options={[
          ['', 'Sem registro'], ['completa', 'Completa'], ['parcial', 'Parcial'], ['comprometida', 'Comprometida'],
        ]} />
        <label className="history-checkbox"><input name="fatigue" type="checkbox" defaultChecked={edit.record.fadiga_alta_serie} /> Muita fadiga</label>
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
        <NumericField name="fatigue" label="Fadiga de 1 a 5" value={edit.record.fadiga_1_5} min={1} max={5} step={1} />
        <NumericField name="weight" label="Peso em quilogramas" value={edit.record.peso_jejum_kg} min={1} />
        <NumericField name="waist" label="Cintura em centímetros" value={edit.record.cintura_cm} min={1} />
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

export default function HistoryTab() {
  const {
    todayIso, workoutSessions, exerciseExecutions, setLogs, allCardioLogs,
    allMealLogs, allHydrationLogs, recentSleepLogs, recentCheckins, userProfile, planVersions, editHistory,
  } = useBayGymStore();
  const [editing, setEditing] = useState<HistoryEdit | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);
  const weightFor = (date: string) =>
    recentCheckins.reduce<DailyCheckinLog | null>((latest, checkin) =>
      checkin.date <= date && checkin.peso_jejum_kg !== null && (!latest || checkin.date > latest.date)
        ? checkin : latest, null)?.peso_jejum_kg ?? userProfile?.peso_inicial_kg ?? null;
  const workouts = workoutSessions.map((session) => {
    const executions = exerciseExecutions.filter((exercise) => exercise.session_id === session.id);
    const ids = new Set(executions.map((exercise) => exercise.id));
    const sets = setLogs.filter((set) => ids.has(set.exercise_execution_id));
    const timing = historyWorkoutTime(session, executions, sets);
    return {
      session, executions, sets, timing,
      summary: summarizeHistoryWorkout(executions, sets),
      calories: timing.seconds === null ? null : estimateHistoryCalories(3.5, weightFor(session.date), timing.seconds),
    };
  });
  const cardios = allCardioLogs.map((record) => ({ record, ...historyCardioEstimate(record, weightFor(record.date)) }));
  const extraRecords: HistoryEdit[] = [
    ...allMealLogs.map((record) => ({ kind: 'meal' as const, record })),
    ...allHydrationLogs.map((record) => ({ kind: 'water' as const, record })),
    ...recentSleepLogs.map((record) => ({ kind: 'sleep' as const, record })),
    ...recentCheckins.map((record) => ({ kind: 'checkin' as const, record })),
  ];
  const dates = [...new Set([
    ...workoutSessions.map((row) => row.date), ...allCardioLogs.map((row) => row.date),
    ...extraRecords.map(({ record }) => 'date' in record ? record.date : ''),
  ].map((date) => date.slice(0, 10)))].filter(Boolean).sort().reverse();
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

  return (
    <div className="history-tab">
      <header><h1 className="font-display"><CalendarDays size={24} /> Histórico</h1></header>
      {dates.length === 0 ? <p className="history-card">Ainda não há registros.</p> : (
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
          {workouts.filter(({ session }) => session.date.slice(0, 10) === date).map(({ session, executions, sets, timing, summary, calories: kcal }) => {
            const version = planVersions.find(({ version }) => version === session.plan_version);
            const planTitle = version ? readWorkoutTitle(version.plan_json, session.sessao_id) : null;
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
                    <div className="history-exercise" key={execution.id}>
                      <h4>{getCatalogExercise(execution.substituted_exercicio_id ?? execution.exercicio_id)?.nome ?? execution.exercicio_id}</h4>
                      {execution.concluido_direto && <p>Concluído diretamente</p>}
                      {execution.encerramento && <p>{execution.encerramento.tipo === 'concluido'
                        ? 'Exercício concluído' : 'Encerrado antecipadamente'}</p>}
                      {sets.filter((set) => set.exercise_execution_id === execution.id).sort((a, b) => a.set_index - b.set_index).map((set) => (
                        <div className="history-set" key={set.id}>
                          <div>
                            <strong>Série {set.set_index} · {setLabel[set.tipo_serie]}{set.status_serie === 'pulada' ? ' · Pulada' : set.status_serie === 'extra' ? ' · Extra' : ''}</strong>
                            <p>{set.carga_kg === null ? 'Sem carga registrada' : `${set.carga_kg} quilogramas`} · {set.reps_feitas ?? '—'} repetições</p>
                            <p>Execução {duration(set.tempo_execucao_serie_seg).toLowerCase()} · Descanso {duration(set.descanso_real_seg).toLowerCase()}</p>
                          </div>
                          <EditButton label={`Editar série ${set.set_index}`} onClick={() => edit({ kind: 'set', record: set })} />
                        </div>
                      ))}
                    </div>
                  ))}
                </details>}
              </article>
            );
          })}
          {cardios.filter(({ record }) => record.date.slice(0, 10) === date).map(({ record, seconds, calories: kcal }) => (
            <article className="history-card" key={record.id}>
              <div className="history-heading"><h3><Activity size={18} /> {record.modalidade}</h3>
                <EditButton label="Editar cardio" onClick={() => edit({ kind: 'cardio', record })} />
              </div>
              <p>{duration(seconds)}{record.distancia_km != null && ' · ' + formatDistance(record.distancia_km)} · {calories(kcal)}</p>
              {record.origem_registro === 'manual' && <small>Registro manual</small>}
            </article>
          ))}
          {extraRecords.filter(({ record }) => 'date' in record && record.date.slice(0, 10) === date).map((entry) => (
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

function readWorkoutTitle(planJson: string, id: string) {
  try {
    const plan = JSON.parse(planJson) as PlanoAtivo;
    return plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.find((session) => session.sessao_id === id)?.nome ?? null;
  } catch {
    return null;
  }
}

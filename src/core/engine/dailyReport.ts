import { describeExport, storageDictionary } from '../storage/dataDictionary';
import type { HyproDatabaseSnapshot } from '../storage/types';
import type { EnergyDay } from './energy';

export const categories = {
  workout_sessions: 'Treinos',
  exercise_executions: 'Exercícios',
  set_logs: 'Séries',
  cardio_logs: 'Cardio',
  meal_logs: 'Alimentação',
  hydration_logs: 'Água',
  sleep_logs: 'Sono',
  daily_checkins: 'Autoavaliação e medidas',
  gamification_events: 'Experiência',
  estimated_daily_kcal: 'Calorias estimadas',
};
type Category = keyof typeof categories;
export const groups = Object.keys(categories) as Category[];
export type Dates = { inicio: string; fim: string } | { dias: string[] };
const prefix = (group: Category) =>
  (group === 'estimated_daily_kcal' ? '' : 'data.') + group + '[].';
const excluded = ['id', 'session_id', 'exercise_execution_id', 'date'];
export function reportFields() {
  const fields = {
    ...storageDictionary().campos,
    ...describeExport({
      estimated_daily_kcal: [
        {
          meals: null,
          workout: null,
          cardio: null,
          basal: null,
          spent: null,
          balance: null,
          needsWeight: false,
          partial: false,
        },
      ],
    }).dicionario.campos,
  };
  return groups.flatMap((group) => {
    const start = prefix(group);
    return Object.entries(fields)
      .filter(([key]) => key.startsWith(start))
      .flatMap(([key, field]) => {
        const name = key.slice(start.length);
        if (
          excluded.includes(name) ||
          name.includes('.') ||
          name.endsWith('[]')
        )
          return [];
        return [{ group, key, name, label: field.significado }];
      });
  });
}

function validateSelection(selection: Dates, today: string) {
  const dates =
    'dias' in selection
      ? [...new Set(selection.dias)].sort()
      : [selection.inicio, selection.fim];
  for (const date of dates) {
    const stamp = Date.parse(date + 'T00:00:00Z');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(stamp) ||
      new Date(stamp).toISOString().slice(0, 10) !== date ||
      date > today
    )
      throw Error('Escolha datas válidas até hoje.');
  }
  if (!dates.length) throw Error('Adicione ao menos um dia.');
  if ('dias' in selection) return { dias: dates };
  if (selection.inicio > selection.fim)
    throw Error('O início precisa ser anterior ou igual ao fim.');
  return selection;
}

type Row = Record<string, unknown>;
export function dailyReport(
  snapshot: HyproDatabaseSnapshot,
  selection: Dates,
  today: string,
  fields: readonly string[],
  energy: EnergyDay[] = [],
) {
  const periodo = validateSelection(selection, today);
  const dates = 'dias' in periodo ? new Set(periodo.dias) : null;
  const includes = (day: string) =>
    'inicio' in periodo
      ? day >= periodo.inicio && day <= periodo.fim
      : dates!.has(day);
  const selected = reportFields().filter((f) => fields.includes(f.key));
  if (!selected.length)
    throw Error('Selecione pelo menos um campo para exportar.');
  const data: Record<string, Row[]> = {};
  const sessions = new Map<string, Row>(),
    executions = new Map<string, Row>();
  const activeDays = new Set<string>();
  let records = 0;
  let estimated_daily_kcal: Row[] | undefined;
  for (const group of groups) {
    const chosen = selected.filter((f) => f.group === group);
    // A set has no local date of its own. Keep its session day even across midnight.
    const rows = group === 'estimated_daily_kcal' ? energy : snapshot[group];
    const filtered: Row[] = [];
    if (chosen.length) {
      if (group === 'estimated_daily_kcal') estimated_daily_kcal = filtered;
      else data[group] = filtered;
    }
    for (const row of rows) {
      let context: Row;
      if ('exercicio_id' in row && 'session_id' in row) {
        const session = sessions.get(row.session_id);
        if (!session) continue;
        context = { ...session, execucao_ref: executions.size + 1 };
        executions.set(row.id, {
          ...context,
          exercicio_id: row.substituted_exercicio_id ?? row.exercicio_id,
        });
      } else if ('exercise_execution_id' in row) {
        const execution = executions.get(row.exercise_execution_id);
        if (!execution) continue;
        context = { ...execution, set_index: row.set_index };
      } else {
        const date = row.date.slice(0, 10);
        if (!includes(date)) continue;
        context = { date };
        if ('sessao_id' in row) {
          context.treino_ref = sessions.size + 1;
          sessions.set(row.id, context);
        }
      }
      if (!chosen.length) continue;
      const output = { ...context };
      for (const field of chosen)
        output[field.name] = (row as unknown as Row)[field.name] ?? null;
      filtered.push(output);
      activeDays.add(String(context.date));
      records++;
    }
  }
  if (!records)
    throw Error('Não há registros para os dias e campos selecionados.');
  const packet = {
    relatorio_versao: '1.0.0',
    periodo,
    campos_selecionados: selected.map((f) => f.key),
    data,
    ...(estimated_daily_kcal ? { estimated_daily_kcal } : {}),
  };
  const { dicionario } = describeExport(packet);
  for (const f of Object.values(dicionario.campos)) {
    if (f.nome === 'treino_ref')
      f.significado = 'Número do treino dentro deste arquivo';
    if (f.nome === 'execucao_ref')
      f.significado = 'Número da execução dentro deste arquivo';
    if (f.nome === 'plan_version')
      f.referencia = 'Versão local no histórico de planos do GymBay';
  }
  return { packet: { ...packet, dicionario }, records, days: activeDays.size };
}

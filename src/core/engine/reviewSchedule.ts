import type { PlanoAtivo } from '../types/protocol';

function shift(day: string, offset: number) {
  const date = new Date(day.slice(0, 10) + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() > 9999 ||
    date.getUTCFullYear() < 1
  )
    throw new Error('Intervalo de revisão fora do calendário.');
  return date.toISOString().slice(0, 10);
}

export function schedule(interval: number | null, today: string) {
  if (interval == null)
    return { intervalo_revisao_dias: null, data_proxima_revisao: null };
  if (!Number.isInteger(interval) || interval < 7)
    throw new Error('Escolha pelo menos 7 dias ou deixe o intervalo vazio.');
  return {
    intervalo_revisao_dias: interval,
    data_proxima_revisao: shift(today, interval),
  };
}

// A manual review remains available without starting a recurring schedule.
export function reviewStart(plan: PlanoAtivo, today: string) {
  if (plan.intervalo_revisao_dias)
    return shift(today, 1 - plan.intervalo_revisao_dias);
  return plan.data_criacao < today ? plan.data_criacao : today;
}

export function reviewIsDue(plan: PlanoAtivo, today: string) {
  return Boolean(
    plan.intervalo_revisao_dias &&
      plan.data_proxima_revisao &&
      today >= plan.data_proxima_revisao.slice(0, 10),
  );
}

export type ManualPeriod = { inicio: string; fim: string };

// Inclusive calendar days. A one-off report can be shorter than the cadence.
export function reviewPeriod(
  plan: PlanoAtivo,
  today: string,
  custom?: ManualPeriod,
) {
  const end = today.slice(0, 10);
  if (!custom) return { inicio: reviewStart(plan, end), fim: end };
  for (const value of [custom.inicio, custom.fim]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || shift(value, 0) !== value)
      throw new Error('Preencha as duas datas com dias válidos.');
  }
  if (custom.inicio > custom.fim)
    throw new Error('A data inicial deve ser anterior ou igual à data final.');
  if (custom.fim > end)
    throw new Error('O período não pode incluir dias futuros.');
  return { inicio: custom.inicio, fim: custom.fim };
}

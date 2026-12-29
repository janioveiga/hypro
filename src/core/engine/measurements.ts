import type { DailyCheckinLog } from '../types/logs';
import { measurementKeys, type MeasurementPatch } from '../types/measurements';

export function withMeasurements(
  previous: DailyCheckinLog | undefined,
  date: string,
  today: string,
  patch: MeasurementPatch,
): DailyCheckinLog {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date > today ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw Error('Escolha uma data válida até hoje.');
  const row: DailyCheckinLog = previous
    ? { ...previous }
    : {
        date,
        id: 'checkin_' + date,
        fadiga_1_5: null,
        nota_excecao_tipo: 'nenhuma',
        nota_excecao_texto: null,
        creatina_tomada: null,
        peso_jejum_kg: null,
        cintura_cm: null,
      };
  for (const key of measurementKeys) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value !== null && (!Number.isFinite(value) || value <= 0))
      throw Error('Informe apenas medidas maiores que zero.');
    if (key === 'peso_jejum_kg' || key === 'cintura_cm') row[key] = value;
    else if (value === null) delete row[key];
    else row[key] = value;
  }
  if (!previous && !measurementKeys.some((k) => row[k] != null))
    throw Error('Informe ao menos uma medida.');
  return row;
}

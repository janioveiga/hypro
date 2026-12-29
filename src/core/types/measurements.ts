export const circumferences = {
  torax_cm: 'Tórax',
  quadril_cm: 'Quadril',
  braco_esquerdo_cm: 'Braço esquerdo',
  braco_direito_cm: 'Braço direito',
  coxa_esquerda_cm: 'Coxa esquerda',
  coxa_direita_cm: 'Coxa direita',
  panturrilha_esquerda_cm: 'Panturrilha esquerda',
  panturrilha_direita_cm: 'Panturrilha direita',
} as const;
export const measurementLabels = {
  peso_jejum_kg: 'Peso em jejum',
  cintura_cm: 'Cintura',
  ...circumferences,
};
export type ExtraMeasurements = Partial<
  Record<keyof typeof circumferences, number>
>;
export type Measurement = keyof typeof measurementLabels;
export const measurementKeys = Object.keys(measurementLabels) as Measurement[];
export const extraKeys = Object.keys(
  circumferences,
) as (keyof typeof circumferences)[];
export type MeasurementPatch = Partial<Record<Measurement, number | null>>;
export type InitialMeasurements = { date: string } & Record<Measurement, number | null>;

export function measurementValues(source?: MeasurementPatch) {
  return Object.fromEntries(measurementKeys.map(key => [key, source?.[key] ?? null])) as Record<Measurement, number | null>;
}

export const unitFor = (key: Measurement) =>
  key === 'peso_jejum_kg' ? 'kg' : 'cm';

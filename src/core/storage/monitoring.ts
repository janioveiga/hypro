// The keys are also used in full backups. Labels may change without breaking them.
export const indicators = {
  focusToday: ['Foco da semana', true],
  waterToday: ['Água', true],
  proteinToday: ['Proteína', true],
  sleepToday: ['Sono', true],
  workouts: ['Treinos concluídos', true],
  cardioTime: ['Tempo real de cardio', true],
  verified: ['Séries verificadas', true],
  unverified: ['Séries não verificadas', true],
  sleepHours: ['Média de sono', true],
  water: ['Média de hidratação', true],
} as const;

export type Indicator = keyof typeof indicators;
export type Monitoring = Record<Indicator, boolean>;
export const indicatorKeys = Object.keys(indicators) as Indicator[];
export const defaults = Object.fromEntries(
  indicatorKeys.map((key) => [key, indicators[key][1]]),
) as Monitoring;

export function isMonitoring(input: unknown): input is Partial<Monitoring> {
  return (
    !!input &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    Object.entries(input).every(
      ([key, value]) =>
        Object.hasOwn(indicators, key) && typeof value === 'boolean',
    )
  );
}

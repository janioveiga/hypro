import type { UserProfile } from '@/core/types/logs';

export type RestingProfile = Pick<UserProfile, 'idade' | 'sexo' | 'altura_cm'>;

// Mifflin–St Jeor, kcal per 24 hours. Round only after any planner multipliers.
export function restingEnergy(profile: RestingProfile | null, weight: number | null) {
  if (!profile || !weight || !Number.isFinite(weight) || weight <= 0) return null;
  const { idade: age, sexo: sex, altura_cm: height } = profile;
  if (
    !Number.isFinite(age) ||
    age < 14 ||
    !height ||
    !Number.isFinite(height) ||
    height <= 0 ||
    (sex !== 'masculino' && sex !== 'feminino' && sex !== 'outro')
  ) {
    return null;
  }
  const sexOffset = sex === 'masculino' ? 5 : sex === 'feminino' ? -161 : -78;
  const value = 10 * weight + 6.25 * height - 5 * age + sexOffset;
  return value > 0 ? value : null;
}

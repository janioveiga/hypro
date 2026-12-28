import type { UserProfile } from '@/core/types/logs';

export type RestingProfile = Pick<UserProfile, 'idade' | 'sexo' | 'altura_cm'>;

// Mifflin–St Jeor, kcal per 24 hours. Round only after any planner multipliers.
export function restingEnergy(profile: RestingProfile | null, weight: number | null) {
  if (!profile || !weight || !Number.isFinite(weight) || weight <= 0) return null;
  const { idade: age, sexo: sex, altura_cm: height } = profile;
  if (!Number.isFinite(age) || age < 18 || !height || !Number.isFinite(height) || height <= 0 ||
      (sex !== 'masculino' && sex !== 'feminino')) return null;
  const value = 10 * weight + 6.25 * height - 5 * age + (sex === 'masculino' ? 5 : -161);
  return value > 0 ? value : null;
}

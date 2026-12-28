import { it, expect } from 'vitest';
import { schedule, reviewIsDue, reviewStart } from '@/core/engine/reviewSchedule';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';

it('does not prefill a new plan and keeps manual analysis available', () => {
  const plan = createDemoPlanoAtivoV1_1('2026-12-10');
  expect(plan.intervalo_revisao_dias).toBeNull();
  expect(plan.data_proxima_revisao).toBeNull();
  expect(reviewIsDue(plan, '2027-05-10')).toBe(false);
  expect(reviewStart(plan, '2027-05-10')).toBe('2026-12-10');
});

it('uses the selected number of days across months, including leap years', () => {
  const plan = { ...createValidSamplePlan(), ...schedule(14, '2028-02-20') };
  expect(reviewIsDue(plan, '2028-03-04')).toBe(false);
  expect(reviewIsDue(plan, '2028-03-05')).toBe(true);
  expect(reviewStart(plan, '2028-03-05')).toBe('2028-02-21');
  expect(() => schedule(0, '2028-03-05')).toThrow();
});

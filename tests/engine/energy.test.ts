import { expect, it } from 'vitest';
import { dailyEnergy, activityHistory } from '@/core/engine/energy';
import type { CardioLog, WorkoutSessionLog } from '@/core/types/logs';

const date = '2027-01-04';
const cardio: CardioLog = {
  id: 'c',
  date,
  modalidade: 'Bike',
  intensidade: 'moderada',
  impacto: 'baixo',
  relacao_treino: 'pos',
  is_alternativo: true,
  duracao_meta_min: 20,
  duracao_real_seg: 1200,
  tempo_prolongado_seg: 600,
  started_at: date + 'T10:00:00Z',
  finished_at: date + 'T10:30:00Z',
};
const session: WorkoutSessionLog = {
  id: 'w',
  date,
  plan_version: 1,
  sessao_id: 's',
  tempo_total_treino_min: 30,
  status: 'completed',
  started_at: date + 'T09:00:00Z',
  finished_at: date + 'T09:30:00Z',
  override_type_applied: null,
};
const input = {
  workoutSessions: [session],
  exerciseExecutions: [],
  setLogs: [],
  allCardioLogs: [cardio],
  recentCheckins: [
    { date: '2027-01-05', peso_jejum_kg: 80 },
    { date: '2027-01-03', peso_jejum_kg: 60 },
  ],
  initialWeight: 50,
};
const fullProfile = { idade: 25, sexo: 'feminino' as const, altura_cm: 165 };
it('uses the last known weight on that date and counts extensions and all meals exactly once without double-counting basal rest', () => {
  const result = dailyEnergy(activityHistory({ ...input, profile: fullProfile }), [
    { date, calorias_kcal: 750 },
    { date, calorias_kcal: 550 },
    { date: '2026-11-01', calorias_kcal: 450 },
  ]);
  // 30min workout (105) + 30min cardio (150) = 255 gross; 60min basal overlap = round(1345 * 3600 / 86400) = 56 -> net exercise = 199 -> spent = 1345 + 199 = 1544
  expect(result[0]).toMatchObject({
    date,
    meals: 1300,
    workout: 105,
    cardio: 150,
    basal: 1345,
    spent: 1544,
    balance: -244,
  });
  expect(result[1]).toMatchObject({
    date: '2026-11-01',
    meals: 450,
    workout: null,
    cardio: null,
    basal: 1245,
    spent: 1245,
    balance: -795,
  });
});
it('distinguishes a missing weight from a day with no activity or a true zero', () => {
  const meals = [{ date, calorias_kcal: 1544 }];
  expect(dailyEnergy(activityHistory({ ...input, profile: fullProfile }), meals)[0].balance).toBe(0);
  const noWeight = activityHistory({
    ...input,
    profile: fullProfile,
    recentCheckins: input.recentCheckins.slice(0, 1),
    initialWeight: null,
  });
  expect(dailyEnergy(noWeight, meals)[0]).toMatchObject({
    meals: 1544,
    balance: null,
    spent: null,
    needsWeight: true,
  });
  expect(dailyEnergy(activityHistory({ ...input, profile: fullProfile }), [])[0]).toMatchObject({
    meals: null,
    basal: 1345,
    spent: 1544,
    balance: null,
  });
});
it('reuses partial session time and ignores skipped sets without double counting session duration', () => {
  const recording = {
    ...session,
    tempo_total_treino_min: null,
    status: 'in_progress' as const,
    finished_at: null,
  };
  const execution = {
    id: 'e',
    session_id: 'w',
    exercicio_id: 'supino',
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: 3,
    prescribed_reps_min: 8,
    prescribed_reps_max: 12,
    prescribed_rir_min: 1,
    prescribed_rir_max: 3,
    prescribed_rest_seg: 120,
  };
  const set = {
    id: 'a',
    exercise_execution_id: 'e',
    set_index: 1,
    tipo_serie: 'trabalho' as const,
    status_serie: 'concluida' as const,
    carga_kg: 20,
    reps_feitas: 8,
    rir_real: null,
    tempo_execucao_serie_seg: 60,
    descanso_real_seg: 120,
    amplitude_rom: null,
    fadiga_alta_serie: false,
    dor_0_10: null,
    red_flags: [],
    started_at: session.started_at,
    finished_at: session.finished_at,
  };
  const records = {
    ...input,
    profile: fullProfile,
    exerciseExecutions: [execution],
    setLogs: [set, { ...set, id: 'b', status_serie: 'pulada' as const }],
  };
  const meals = [{ date, calorias_kcal: 2000 }];
  const partial = dailyEnergy(
    activityHistory({ ...records, workoutSessions: [recording] }),
    meals,
  );
  // 180s workout (10.5) + 1800s cardio (150) = 160.5 gross; 1980s overlap = round(1345*1980/86400) = 31 -> net 129.5 -> spent 1474.5
  expect(partial[0]).toMatchObject({
    partial: true,
    workout: 10.5,
    basal: 1345,
    spent: 1474.5,
    balance: 525.5,
  });
  expect(dailyEnergy(activityHistory(records), meals)[0]).toMatchObject({
    partial: false,
    workout: 105,
    basal: 1345,
    spent: 1544,
    balance: 456,
  });
});
it('counts resting expenditure once, supports age >= 14 and sexo outro, and returns null balance when basal cannot be calculated', () => {
  const rows = dailyEnergy(activityHistory({ ...input, profile: fullProfile }), [
    { date, calorias_kcal: 1800 }, { date, calorias_kcal: 100 },
    { date: '2027-01-02', calorias_kcal: 1500 }
  ]);
  expect(rows[0]).toMatchObject({ basal: 1345, spent: 1544, balance: 356 });
  expect(rows[1]).toMatchObject({ basal: 1245, spent: 1245, balance: 255 });
  expect(dailyEnergy(activityHistory(input), [{ date, calorias_kcal: 1800 }])[0])
    .toMatchObject({ basal: null, spent: 255, balance: null });
  // sexo 'outro' (midpoint -78) and age 16 now compute valid basal expenditure
  expect(dailyEnergy(activityHistory({ ...input, profile: { ...fullProfile, sexo: 'outro' as const } }), [{ date, calorias_kcal: 1800 }])[0].basal)
    .toBe(1428);
  expect(dailyEnergy(activityHistory({ ...input, profile: { ...fullProfile, idade: 16 } }), [{ date, calorias_kcal: 1800 }])[0].basal)
    .toBe(1390);
  // Under 14 or missing height still returns null basal
  for (const invalid of [{ ...fullProfile, idade: 13 }, { ...fullProfile, altura_cm: null }]) {
    expect(dailyEnergy(activityHistory({ ...input, profile: invalid }), [{ date, calorias_kcal: 1800 }])[0])
      .toMatchObject({ basal: null, spent: 255, balance: null });
  }
});

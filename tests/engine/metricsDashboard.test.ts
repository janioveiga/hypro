import { describe, expect, it } from 'vitest';
import { buildMetricsDashboard } from '@/core/engine/metricsDashboard';
import type { ExerciseExecutionLog, SetLog, WorkoutSessionLog } from '@/core/types/logs';

const emptyInput = {
  todayIso: '2027-01-04',
  period: 7,
  workoutSessions: [],
  exerciseExecutions: [],
  setLogs: [],
  cardioLogs: [],
  hydrationLogs: [],
  sleepLogs: [],
} as const;

const start = '2027-01-04T12:00:00.000Z';
const finish = '2027-01-04T12:30:00.000Z';
const workout: WorkoutSessionLog = {
  id: 'completed',
  date: '2027-01-04',
  plan_version: 1,
  sessao_id: 'session',
  started_at: start,
  finished_at: finish,
  tempo_total_treino_min: 30,
  override_type_applied: null,
  status: 'completed',
};
const execution: ExerciseExecutionLog = {
  id: 'guided',
  session_id: 'completed',
  exercicio_id: 'supino',
  substituted_exercicio_id: 'supino_alternativo',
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
const workSet: SetLog = {
  id: 'work',
  exercise_execution_id: 'guided',
  set_index: 1,
  tipo_serie: 'trabalho',
  status_serie: 'concluida',
  carga_kg: 30,
  reps_feitas: 8,
  rir_real: 2,
  tempo_execucao_serie_seg: 30,
  descanso_real_seg: 120,
  amplitude_rom: 'completa',
  fadiga_alta_serie: false,
  dor_0_10: null,
  red_flags: [],
  started_at: start,
  finished_at: finish,
};

describe('Métricas locais', () => {
  it('uses inclusive calendar windows across the year boundary', () => {
    const events = [
      { ...workout, id: 'outside-long', date: '2026-12-07' },
      { ...workout, id: 'first-long', date: '2026-12-08' },
      { ...workout, id: 'first-short', date: '2026-12-29' },
      workout,
      { ...workout, id: 'future', date: '2027-01-05' },
    ];
    const weekly = buildMetricsDashboard({ ...emptyInput, workoutSessions: events });
    const monthly = buildMetricsDashboard({ ...emptyInput, workoutSessions: events, period: 28 });

    expect(weekly.days).toHaveLength(7);
    expect(weekly.days[0].date).toBe('2026-12-29');
    expect(weekly.days[6].date).toBe('2027-01-04');
    expect(weekly.workouts).toBe(2);
    expect(monthly.days).toHaveLength(28);
    expect(monthly.days[0].date).toBe('2026-12-08');
    expect(monthly.workouts).toBe(3);
  });

  it('keeps guided work and calibration separate from direct completion in completed workouts', () => {
    const result = buildMetricsDashboard({
      ...emptyInput,
      workoutSessions: [
        workout,
        { ...workout, id: 'current', status: 'in_progress' },
        { ...workout, id: 'abandoned', status: 'abandoned' },
      ],
      exerciseExecutions: [
        execution,
        { ...execution, id: 'direct', concluido_direto: true },
        { ...execution, id: 'current-exercise', session_id: 'current', concluido_direto: true },
        { ...execution, id: 'abandoned-exercise', session_id: 'abandoned' },
      ],
      setLogs: [
        workSet,
        { ...workSet, id: 'calibration', tipo_serie: 'calibracao' },
        { ...workSet, id: 'warmup', tipo_serie: 'aquecimento' },
        { ...workSet, id: 'skipped', status_serie: 'pulada' },
        { ...workSet, id: 'extra', status_serie: 'extra' },
        { ...workSet, id: 'from-direct', exercise_execution_id: 'direct' },
        { ...workSet, id: 'from-abandoned', exercise_execution_id: 'abandoned-exercise' },
      ],
    });

    expect(result).toMatchObject({ workouts: 1, verifiedSets: 3, unverifiedSets: 3 });
    expect(result.days[6]).toMatchObject({ verifiedSets: 3, unverifiedSets: 3 });
  });

  it('adds actual and extended cardio, preserving a recorded zero and averaging only recorded days', () => {
    const result = buildMetricsDashboard({
      ...emptyInput,
      cardioLogs: [
        {
          id: 'cardio',
          date: '2027-01-04',
          is_alternativo: true,
          modalidade: 'Caminhada',
          intensidade: 'Z2',
          impacto: 'baixo',
          relacao_treino: 'descanso',
          duracao_meta_min: 30,
          duracao_real_seg: 615,
          tempo_prolongado_seg: 17,
          started_at: start,
          finished_at: finish,
        },
      ],
      hydrationLogs: [
        { id: 'water-a', date: '2027-01-04', logged_at: start, agua_ml: 300, modo_registro: 'copos' },
        { id: 'water-b', date: '2027-01-04', logged_at: finish, agua_ml: 700, modo_registro: 'copos' },
        { id: 'water-zero', date: '2027-01-02', logged_at: start, agua_ml: 0, modo_registro: 'copos' },
      ],
      sleepLogs: [
        { id: 'sleep-a', date: '2027-01-04', horas_sono: 8, qualidade_sono: 4, observacao: null },
        { id: 'sleep-b', date: '2027-01-02', horas_sono: 7, qualidade_sono: 4, observacao: null },
      ],
    });

    expect(result.cardio).toMatchObject({ total: 632, recordedDays: 1 });
    expect(result.sleep).toMatchObject({ average: 7.5, recordedDays: 2 });
    expect(result.hydration).toMatchObject({ average: 500, recordedDays: 2 });
    expect(result.days[4].waterMl).toBe(0);
    expect(result.days[5]).toMatchObject({ waterMl: null, sleepHours: null, cardioSeconds: null });
    expect(buildMetricsDashboard(emptyInput).sleep.average).toBeNull();
  });
});

import { isDoubleProgressionReady } from '@/core/engine/metricsEngine';
it('uses the target saved on each set, and excludes special techniques from automatic progression', () => {
  const customized: SetLog = {
    ...workSet,
    meta_individual: { tipo_serie:'trabalho', carga_alvo_kg:20, reps_alvo:8, rir_alvo:2, descanso_seg:75 },
  };
  const one = {...execution, prescribed_sets:1, substituted_exercicio_id:null};
  expect(isDoubleProgressionReady({...one, substituted_exercicio_id:"outro"},[customized])).toBe(false);
  expect(isDoubleProgressionReady(one,[customized])).toBe(true);
  expect(isDoubleProgressionReady(one,[{...customized, reps_feitas:7}])).toBe(false);
  expect(isDoubleProgressionReady(one,[{...customized, rir_real:1}])).toBe(false);
  for (const tipo_serie of ['ate_falha','drop_set','aquecimento'] as const)
    expect(isDoubleProgressionReady(one,[{...workSet,tipo_serie,reps_feitas:12}])).toBe(false);
});

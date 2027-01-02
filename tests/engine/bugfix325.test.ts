import { describe, expect, it } from 'vitest';
import {
  computeReviewAggregates,
  isDoubleProgressionReady,
} from '@/core/engine/metricsEngine';
import { forecastLoad } from '@/core/engine/loadForecast';
import { weeklyFocus } from '@/core/engine/focus';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import type { BayGymState } from '@/state/useBayGymStore';
import type {
  ExerciseExecutionLog,
  SetLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import { createValidSamplePlan } from '../fixtures/samplePlan';

function makeSession(id: string, date: string): WorkoutSessionLog {
  return {
    id,
    date,
    plan_version: 1,
    sessao_id: 'seg_upper_a',
    started_at: `${date}T09:00:00.000Z`,
    finished_at: `${date}T10:00:00.000Z`,
    tempo_total_treino_min: 60,
    override_type_applied: null,
    status: 'completed',
  };
}

function makeExec(id: string, sessionId: string, prescribedSets = 3): ExerciseExecutionLog {
  return {
    id,
    session_id: sessionId,
    exercicio_id: 'supino_reto_barra',
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: prescribedSets,
    prescribed_reps_min: 8,
    prescribed_reps_max: 12,
    prescribed_rir_min: 1,
    prescribed_rir_max: 2,
    prescribed_rest_seg: 90,
  };
}

function makeSet(
  id: string,
  execId: string,
  setIndex: number,
  overrides: Partial<SetLog> = {}
): SetLog {
  return {
    id,
    exercise_execution_id: execId,
    set_index: setIndex,
    tipo_serie: 'trabalho',
    status_serie: 'concluida',
    carga_kg: 40,
    reps_feitas: 12,
    rir_real: 2,
    tempo_execucao_serie_seg: 30,
    descanso_real_seg: 90,
    amplitude_rom: 'completa',
    fadiga_alta_serie: false,
    dor_0_10: null,
    red_flags: [],
    started_at: '2027-01-04T09:00:00.000Z',
    finished_at: '2027-01-04T09:00:30.000Z',
    ...overrides,
  };
}

describe('GymBay 3.25 — Engine bugfixes', () => {
  it('computes workout adherence against prescribed training days rather than raw availability', () => {
    const plan = createValidSamplePlan();
    plan.perfil_resumo.disponibilidade_dias_semana = 6;
    plan.perfil_resumo.disponibilidade_dias_semana_lista = [
      'segunda',
      'terca',
      'quarta',
      'quinta',
      'sexta',
      'sabado',
    ];
    // Sample plan schedules exactly 4 training days per week (seg, ter, qui, sex)
    const dates = [
      '2027-01-04',
      '2027-01-05',
      '2027-01-07',
      '2027-01-08',
      '2027-01-11',
      '2027-01-12',
      '2027-01-14',
      '2027-01-15',
      '2027-01-18',
      '2027-01-19',
      '2027-01-21',
      '2027-01-22',
    ];
    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions: dates.map((d, i) => makeSession(`ws-${i}`, d)),
        exerciseExecutions: [],
        setLogs: [],
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-24' // 21 days = 3 full weeks -> 3 * 4 = 12 expected workouts
    );

    expect(agg.treinos.sessoes_esperadas).toBe(12);
    expect(agg.treinos.aderencia_registro_pct).toBe(100);
    expect(agg.treinos.aderencia_meta_pct).toBe(100);
  });

  it('handles plans with 0 prescribed training days without fake denominator', () => {
    const plan = createValidSamplePlan();
    plan.perfil_resumo.disponibilidade_dias_semana = 0;
    plan.perfil_resumo.disponibilidade_dias_semana_lista = [];
    plan.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa =
      plan.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa.map((d) => ({
        ...d,
        tipo_dia: 'descanso_total' as const,
        sessao_id: null,
      }));
    plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino = [];

    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions: [],
        exerciseExecutions: [],
        setLogs: [],
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-24'
    );

    expect(agg.treinos.sessoes_esperadas).toBe(0);
    expect(agg.treinos.aderencia_registro_pct).toBe(0);
    expect(agg.treinos.aderencia_meta_pct).toBeNull();
  });

  it('marks Double Progression and forecast ready when load is easy (RIR above max) and in RIR calibration weeks', () => {
    const execEasy = makeExec('ex-easy', 'ws-1', 1);
    const easySet = makeSet('s-easy', 'ex-easy', 1, { reps_feitas: 12, rir_real: 4 });
    expect(isDoubleProgressionReady(execEasy, [easySet])).toBe(true);

    // Forecast with 2 easy sessions at 40 kg (RIR 4 on 1-2 target)
    const s1 = makeSession('ws-1', '2027-01-04');
    const s2 = makeSession('ws-2', '2027-01-08');
    const s3 = { ...makeSession('ws-3', '2027-01-11'), status: 'in_progress' as const };
    const e1 = makeExec('e-1', 'ws-1', 1);
    const e2 = makeExec('e-2', 'ws-2', 1);
    const e3 = makeExec('e-3', 'ws-3', 1);
    const easyForecast = forecastLoad({
      workoutSessions: [s1, s2, s3],
      exerciseExecutions: [e1, e2, e3],
      setLogs: [
        makeSet('st-1', 'e-1', 1, { rir_real: 4 }),
        makeSet('st-2', 'e-2', 1, { rir_real: 4 }),
      ],
      execution: e3,
      setIndex: 1,
      workIndex: 1,
      type: 'trabalho',
      repsMin: 8,
      repsMax: 12,
      rirMin: 1,
    });
    expect(easyForecast.kg).toBeGreaterThan(40);

    // Calibration week: 2 working sets + 1 calibration set = 3 prescribed sets
    const execCal = makeExec('ex-cal', 'ws-1', 3);
    const calSets = [
      makeSet('c-1', 'ex-cal', 1, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
      makeSet('c-2', 'ex-cal', 2, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
      makeSet('c-3', 'ex-cal', 3, { tipo_serie: 'calibracao', reps_feitas: 12, rir_real: 0 }),
    ];
    expect(isDoubleProgressionReady(execCal, calSets)).toBe(true);

    const ec1 = makeExec('ec-1', 'ws-1', 3);
    const ec2 = makeExec('ec-2', 'ws-2', 3);
    const ec3 = makeExec('ec-3', 'ws-3', 3);
    const calForecast = forecastLoad({
      workoutSessions: [s1, s2, s3],
      exerciseExecutions: [ec1, ec2, ec3],
      setLogs: [
        makeSet('sc1-1', 'ec-1', 1, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
        makeSet('sc1-2', 'ec-1', 2, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
        makeSet('sc1-3', 'ec-1', 3, { tipo_serie: 'calibracao', reps_feitas: 12, rir_real: 0 }),
        makeSet('sc2-1', 'ec-2', 1, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
        makeSet('sc2-2', 'ec-2', 2, { tipo_serie: 'trabalho', reps_feitas: 12, rir_real: 2 }),
        makeSet('sc2-3', 'ec-2', 3, { tipo_serie: 'calibracao', reps_feitas: 12, rir_real: 0 }),
      ],
      execution: ec3,
      setIndex: 1,
      workIndex: 1,
      type: 'trabalho',
      repsMin: 8,
      repsMax: 12,
      rirMin: 1,
    });
    expect(calForecast.kg).toBeGreaterThan(40);

    // Special techniques / warmups remain excluded
    const one = makeExec('ex-one', 'ws-1', 1);
    for (const tipo_serie of ['ate_falha', 'drop_set', 'aquecimento', 'calibracao'] as const) {
      expect(isDoubleProgressionReady(one, [makeSet('st-x', 'ex-one', 1, { tipo_serie })])).toBe(false);
    }
  });

  it('normalizes full ISO timestamps in weeklyFocus and honors userProfile creatine start date override', () => {
    const plan = createDemoPlanoAtivoV1_1('2026-12-28');
    plan.estado_controle.data_inicio_creatina = '2026-12-28';
    const state = {
      todayIso: '2026-12-29',
      userProfile: { data_inicio_creatina: '2026-12-30' },
      planVersions: [{ created_at: '2026-12-28T10:00:00Z', is_active: true }],
      activePlan: plan,
      workoutSessions: [
        { date: '2026-12-29T18:30:00.000Z', status: 'completed' },
      ],
      allCardioLogs: [
        { date: '2026-12-29T19:00:00.000Z', duracao_real_seg: 3600, tempo_prolongado_seg: 0 },
      ],
      allHydrationLogs: [
        { date: '2026-12-29T11:00:00.000Z', agua_ml: 4000 },
      ],
      recentSleepLogs: [
        { date: '2026-12-29T07:00:00.000Z', horas_sono: 8 },
      ],
      recentCheckins: [
        { date: '2026-12-29T08:00:00.000Z', creatina_tomada: false },
      ],
    } as unknown as BayGymState;

    const result = weeklyFocus(state);
    const dec29 = result.days.find((d) => d.date === '2026-12-29')!;
    expect(dec29.items.Treino).toBe(true);
    expect(dec29.items.Água).toBe(true);
    expect(dec29.items.Sono).toBe(true);
    if ('Cardio' in dec29.items) {
      expect(dec29.items.Cardio).toBe(true);
    }
    expect(dec29.items.Creatina).toBeUndefined();
  });
});

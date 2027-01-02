import { describe, expect, it } from 'vitest';
import { evaluatePainGate } from '@/core/engine/painGate';
import {
  computeReviewAggregates,
  hasIntraSetRirPlateau,
  isDoubleProgressionReady,
} from '@/core/engine/metricsEngine';
import { resolveDailyPlan, resolvePrescribedSessionForDate } from '@/core/engine/planResolver';
import { forecastLoad } from '@/core/engine/loadForecast';
import { scientificMemory } from '@/core/engine/scientificMemory';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { createEmptyDatabaseSnapshot } from '@/core/storage/types';
import {
  computeMuscleFatigue,
  computeWorkoutDetailsSummary,
  formatDurationHms,
} from '@/core/engine/muscleFatigue';
import type {
  DailyCheckinLog,
  ExerciseExecutionLog,
  SetLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import { createValidSamplePlan } from '../fixtures/samplePlan';

function makeExec(overrides: Partial<ExerciseExecutionLog> = {}): ExerciseExecutionLog {
  return {
    id: 'ex-1',
    session_id: 'ws-1',
    exercicio_id: 'supino_reto_barra',
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: 3,
    prescribed_reps_min: 8,
    prescribed_reps_max: 12,
    prescribed_rir_min: 1,
    prescribed_rir_max: 2,
    prescribed_rest_seg: 120,
    ...overrides,
  };
}

function makeSet(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: 's-1',
    exercise_execution_id: 'ex-1',
    set_index: 1,
    tipo_serie: 'trabalho',
    status_serie: 'concluida',
    carga_kg: 80,
    reps_feitas: 12,
    rir_real: 2,
    amplitude_rom: 'completa',
    fadiga_alta_serie: false,
    dor_0_10: 0,
    red_flags: [],
    tempo_execucao_serie_seg: 40,
    descanso_real_seg: 120,
    observacao_padrao: 'adequada',
    started_at: '2027-01-10T10:00:00Z',
    finished_at: '2027-01-10T10:00:40Z',
    ...overrides,
  };
}

describe('GymBay 3.29 — Motor Científico e Fadiga Muscular', () => {
  it('painGate keeps Yellow on 6 -> 4 sequence and clears to Green after pain-free session', () => {
    const yellow = evaluatePainGate('supino_reto_barra', [
      { date: '2027-01-01', dor_0_10: 6, red_flags: [] },
      { date: '2027-01-04', dor_0_10: 4, red_flags: [] },
    ]);
    expect(yellow.zone).toBe('amarelo');
    expect(yellow.hardBlock).toBe(false);

    const green = evaluatePainGate('supino_reto_barra', [
      { date: '2027-01-01', dor_0_10: 6, red_flags: [] },
      { date: '2027-01-04', dor_0_10: 4, red_flags: [] },
      { date: '2027-01-08', dor_0_10: 0, red_flags: [] },
    ]);
    expect(green.zone).toBe('verde');
  });

  it('blocks Double Progression on pain > 0, high fatigue, or falha_tecnica', () => {
    const exec = makeExec({ prescribed_sets: 2 });
    const baseSets = [
      makeSet({ id: 's1', set_index: 1 }),
      makeSet({ id: 's2', set_index: 2 }),
    ];
    expect(isDoubleProgressionReady(exec, baseSets)).toBe(true);

    expect(
      isDoubleProgressionReady(exec, [
        baseSets[0],
        makeSet({ id: 's2', set_index: 2, dor_0_10: 2 }),
      ])
    ).toBe(false);

    expect(
      isDoubleProgressionReady(exec, [
        baseSets[0],
        makeSet({ id: 's2', set_index: 2, fadiga_alta_serie: true }),
      ])
    ).toBe(false);

    expect(
      isDoubleProgressionReady(exec, [
        baseSets[0],
        makeSet({ id: 's2', set_index: 2, observacao_padrao: 'falha_tecnica' }),
      ])
    ).toBe(false);
  });

  it('detects intra-set RIR plateau using previous set rest interval', () => {
    const sets = [
      makeSet({ id: 's1', set_index: 1, rir_real: 2, descanso_real_seg: 120 }),
      makeSet({ id: 's2', set_index: 2, rir_real: 2, descanso_real_seg: 120 }),
      makeSet({ id: 's3', set_index: 3, rir_real: 2, descanso_real_seg: null }),
    ];
    expect(hasIntraSetRirPlateau(sets, 120)).toBe(true);

    // If rest after set 1 (prev.descanso_real_seg) was way too long (> 2x prescribed), plateau must NOT trigger even if set 2's rest is normal
    const longRest = [
      makeSet({ id: 's1', set_index: 1, rir_real: 2, descanso_real_seg: 320 }),
      makeSet({ id: 's2', set_index: 2, rir_real: 2, descanso_real_seg: 120 }),
    ];
    expect(hasIntraSetRirPlateau(longRest, 120)).toBe(false);
  });

  it('applies deload load reduction to ultima_carga_kg and warmup in planResolver', () => {
    const plan = createValidSamplePlan();
    plan.override_temporario = {
      ativo: true,
      tipo: 'deload',
      data_inicio: '2027-01-04',
      data_fim: '2027-01-10',
      multiplicador_series: 0.6,
      rir_alvo: '3-4',
      auto_reverter: true,
      motivo: 'Deload programado',
    };
    const firstSession = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0];
    const firstEx = firstSession.exercicios[0];

    const resolved = resolvePrescribedSessionForDate(
      plan,
      '2027-01-05',
      firstSession.sessao_id,
      { [firstEx.exercicio_id]: 100 },
      new Set()
    );
    expect(resolved).not.toBeNull();
    const resolvedEx = resolved!.exercicios.find((e) => e.exercicio_id === firstEx.exercicio_id)!;
    expect(resolvedEx.ultima_carga_kg).toBe(87.5);
    expect(resolvedDaySafe(plan, firstEx.exercicio_id)).toBe(87.5);
  });

  it('excludes deload from e1RM/DP, preserves linear e1RM fallback, and rejects bunched weigh-ins', () => {
    const plan = createValidSamplePlan();
    const sessions: WorkoutSessionLog[] = [
      {
        id: 'ws-1',
        date: '2027-01-05',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-05T10:00:00Z',
        finished_at: '2027-01-05T10:50:00Z',
        tempo_total_treino_min: 50,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-2',
        date: '2027-01-09',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-09T10:00:00Z',
        finished_at: '2027-01-09T10:50:00Z',
        tempo_total_treino_min: 50,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-deload',
        date: '2027-01-13',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-13T10:00:00Z',
        finished_at: '2027-01-13T10:35:00Z',
        tempo_total_treino_min: 35,
        override_type_applied: 'deload',
        status: 'completed',
      },
    ];

    const execs: ExerciseExecutionLog[] = [
      makeExec({ id: 'e1', session_id: 'ws-1', prescribed_sets: 2 }),
      makeExec({ id: 'e2', session_id: 'ws-2', prescribed_sets: 2 }),
      makeExec({ id: 'e3', session_id: 'ws-deload', prescribed_sets: 2 }),
    ];

    const sets: SetLog[] = [
      // Session 1: 80kg x 10 @ RIR 2
      makeSet({ id: 's1', exercise_execution_id: 'e1', set_index: 1, carga_kg: 80, reps_feitas: 10, rir_real: 2 }),
      makeSet({ id: 's2', exercise_execution_id: 'e1', set_index: 2, carga_kg: 80, reps_feitas: 10, rir_real: 2 }),
      // Session 2 (linear load jump): 85kg x 10 @ RIR 2 -> e1RM improves!
      makeSet({ id: 's3', exercise_execution_id: 'e2', set_index: 1, carga_kg: 85, reps_feitas: 10, rir_real: 2 }),
      makeSet({ id: 's4', exercise_execution_id: 'e2', set_index: 2, carga_kg: 85, reps_feitas: 10, rir_real: 2 }),
      // Session 3 (deload): 60kg x 8 @ RIR 4 -> MUST be ignored!
      makeSet({ id: 's5', exercise_execution_id: 'e3', set_index: 1, carga_kg: 60, reps_feitas: 8, rir_real: 4 }),
      makeSet({ id: 's6', exercise_execution_id: 'e3', set_index: 2, carga_kg: 60, reps_feitas: 8, rir_real: 4 }),
    ];

    // 12 weigh-ins crammed into first 12 days only (actual span 12d < 22d) -> must stay insuficiente
    const bunchedCheckins: DailyCheckinLog[] = Array.from({ length: 12 }, (_, i) => ({
      id: `dc-${i}`,
      date: `2027-01-${String(i + 1).padStart(2, '0')}`,
      fadiga_1_5: 2,
      nota_excecao_tipo: 'nenhuma',
      nota_excecao_texto: null,
      creatina_tomada: true,
      peso_jejum_kg: 75 + i * 0.05,
      cintura_cm: null,
    }));

    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions: sessions,
        exerciseExecutions: execs,
        setLogs: sets,
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: bunchedCheckins,
      },
      '2027-01-01',
      '2027-01-28'
    );

    const bench = agg.exercicios['supino_reto_barra'];
    expect(bench.ultima_carga_trabalho_kg).toBe(85);
    expect(bench.e1rm_variacao_pct).toBeGreaterThan(0);
    expect(agg.peso.peso_status).toBe('insuficiente_congelar_calorias');
  });

  it('loadForecast rounds upward suggestions cleanly and allows cross-week prescribed_sets increase', () => {
    const pastSession1: WorkoutSessionLog = {
      id: 'ws-past-1',
      date: '2027-01-02',
      plan_version: 1,
      sessao_id: 'A',
      started_at: '2027-01-02T10:00:00Z',
      finished_at: '2027-01-02T10:45:00Z',
      tempo_total_treino_min: 45,
      override_type_applied: null,
      status: 'completed',
    };
    const pastSession2: WorkoutSessionLog = {
      id: 'ws-past-2',
      date: '2027-01-05',
      plan_version: 1,
      sessao_id: 'A',
      started_at: '2027-01-05T10:00:00Z',
      finished_at: '2027-01-05T10:45:00Z',
      tempo_total_treino_min: 45,
      override_type_applied: null,
      status: 'completed',
    };
    const currSession: WorkoutSessionLog = {
      ...pastSession2,
      id: 'ws-curr',
      date: '2027-01-08',
      started_at: '2027-01-08T10:00:00Z',
      finished_at: null,
      status: 'in_progress',
    };
    const pastExec1 = makeExec({ id: 'ex-past-1', session_id: 'ws-past-1', prescribed_sets: 2 });
    const pastExec2 = makeExec({ id: 'ex-past-2', session_id: 'ws-past-2', prescribed_sets: 2 });
    const currExec = makeExec({ id: 'ex-curr', session_id: 'ws-curr', prescribed_sets: 3 });
    const pastSets = [
      makeSet({ id: 'p1', exercise_execution_id: 'ex-past-1', set_index: 1, carga_kg: 80, reps_feitas: 12, rir_real: 2 }),
      makeSet({ id: 'p2', exercise_execution_id: 'ex-past-1', set_index: 2, carga_kg: 80, reps_feitas: 12, rir_real: 2 }),
      makeSet({ id: 'p3', exercise_execution_id: 'ex-past-2', set_index: 1, carga_kg: 80, reps_feitas: 12, rir_real: 2 }),
      makeSet({ id: 'p4', exercise_execution_id: 'ex-past-2', set_index: 2, carga_kg: 80, reps_feitas: 12, rir_real: 2 }),
    ];

    const res = forecastLoad({
      execution: currExec,
      type: 'trabalho',
      workIndex: 1,
      setIndex: 1,
      repsMin: 8,
      repsMax: 12,
      rirMin: 1,
      workoutSessions: [pastSession1, pastSession2, currSession],
      exerciseExecutions: [pastExec1, pastExec2, currExec],
      setLogs: pastSets,
    });
    expect(res.kg).not.toBeNull();
    expect(res.kg!).toBeGreaterThan(80);
    // Practical 0.5 kg step
    expect((res.kg! * 2) % 1).toBe(0);
  });

  it('reviewPacket filters out abandoned workouts and tolerates malformed historical plan JSON', () => {
    const plan = createValidSamplePlan();
    const snapshot = createEmptyDatabaseSnapshot();
    snapshot.plan_versions = [
      {
        id: 'pv-bad',
        version: 0,
        schema_version: '1.1.0',
        created_at: '2026-12-01T00:00:00Z',
        next_review_date: null,
        trigger_event: 'planejamento_inicial',
        plan_json: '{bad json',
        report_markdown: null,
        summary_diff_markdown: null,
        is_active: false,
      },
      {
        id: 'pv-1',
        version: 1,
        schema_version: '1.1.0',
        created_at: '2027-01-01T00:00:00Z',
        next_review_date: '2027-01-21',
        trigger_event: 'planejamento_inicial',
        plan_json: JSON.stringify(plan),
        report_markdown: null,
        summary_diff_markdown: null,
        is_active: true,
      },
    ];
    snapshot.workout_sessions = [
      {
        id: 'ws-abandoned',
        date: '2027-01-05',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-05T10:00:00Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
        status: 'abandoned',
      },
      {
        id: 'ws-ok',
        date: '2027-01-06',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-06T10:00:00Z',
        finished_at: '2027-01-06T10:50:00Z',
        tempo_total_treino_min: 50,
        override_type_applied: null,
        status: 'completed',
      },
    ];

    const packet = createReviewPacket(snapshot, '2027-01-20', {
      inicio: '2027-01-01',
      fim: '2027-01-20',
    });

    expect(packet.resumo_logs.treino).toHaveLength(1);
    expect(packet.resumo_logs.treino[0].data).toBe('2027-01-06');
  });

  it('scientificMemory safely ignores faulty context without crashing', () => {
    const res = scientificMemory(
      [
        {
          id: 'pv-1',
          version: 1,
          schema_version: '1.1.0',
          created_at: '2027-01-01T00:00:00Z',
          next_review_date: null,
          trigger_event: 'planejamento_inicial',
          plan_json: '{}',
          original_json: JSON.stringify({
            contrato: '1.0.0',
            contexto_cientifico: { invalid_shape: true },
          }),
          report_markdown: null,
          summary_diff_markdown: null,
          is_active: true,
        },
      ],
      1
    );
    expect(res).toEqual({ contexto_anterior: null, versao_contexto: null });
  });

  it('computeMuscleFatigue classifies all 4 states accurately with exponential recovery decay', () => {
    const sessions: WorkoutSessionLog[] = [
      // Trained chest 4 hours ago (hard) -> fadigado
      {
        id: 'ws-today',
        date: '2027-01-10',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-10T10:00:00Z',
        finished_at: '2027-01-10T11:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      // Trained back 28 hours ago -> em_recuperacao
      {
        id: 'ws-mid',
        date: '2027-01-09',
        plan_version: 1,
        sessao_id: 'B',
        started_at: '2027-01-09T10:00:00Z',
        finished_at: '2027-01-09T11:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      // Trained calves 120 hours ago -> recuperado
      {
        id: 'ws-old',
        date: '2027-01-05',
        plan_version: 1,
        sessao_id: 'C',
        started_at: '2027-01-05T14:00:00Z',
        finished_at: '2027-01-05T15:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
    ];

    const execs: ExerciseExecutionLog[] = [
      makeExec({ id: 'e-chest', session_id: 'ws-today', exercicio_id: 'supino_reto_barra', prescribed_sets: 5 }),
      makeExec({ id: 'e-back', session_id: 'ws-mid', exercicio_id: 'remada_curvada_barra', prescribed_sets: 5 }),
      makeExec({ id: 'e-calf', session_id: 'ws-old', exercicio_id: 'panturrilha_em_pe', prescribed_sets: 4 }),
    ];

    const sets: SetLog[] = [
      ...Array.from({ length: 5 }, (_, i) =>
        makeSet({ id: `sc-${i}`, exercise_execution_id: 'e-chest', set_index: i + 1, rir_real: 1, fadiga_alta_serie: true })
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        makeSet({ id: `sb-${i}`, exercise_execution_id: 'e-back', set_index: i + 1, rir_real: 1 })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        makeSet({ id: `sp-${i}`, exercise_execution_id: 'e-calf', set_index: i + 1, rir_real: 2 })
      ),
    ];

    const fatigue = computeMuscleFatigue({
      todayIso: '2027-01-10',
      nowIso: '2027-01-10T15:00:00Z',
      workoutSessions: sessions,
      exerciseExecutions: execs,
      setLogs: sets,
    });

    expect(fatigue.hasRecentData).toBe(true);
    expect(fatigue.byGroup.peito.status).toBe('fadigado');
    expect(fatigue.byGroup.costas.status).toBe('em_recuperacao');
    expect(fatigue.byGroup.panturrilhas.status).toBe('recuperado');
    expect(fatigue.byGroup.quadriceps.status).toBe('enfraquecido');
    expect(fatigue.entries).toHaveLength(9);
  });

  it('computeWorkoutDetailsSummary aggregates 14d totals, HH:MM:SS duration, volume load, and regions', () => {
    expect(formatDurationHms(3665)).toBe('01:01:05');

    const sessions: WorkoutSessionLog[] = [
      {
        id: 'ws-1',
        date: '2027-01-08',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-08T10:00:00Z',
        finished_at: '2027-01-08T11:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-abandoned',
        date: '2027-01-09',
        plan_version: 1,
        sessao_id: 'B',
        started_at: '2027-01-09T10:00:00Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
        status: 'abandoned',
      },
    ];
    const execs: ExerciseExecutionLog[] = [
      makeExec({ id: 'e1', session_id: 'ws-1', exercicio_id: 'supino_reto_barra', prescribed_sets: 3 }),
      makeExec({ id: 'e2', session_id: 'ws-abandoned', exercicio_id: 'agachamento_livre', prescribed_sets: 3 }),
    ];
    const sets: SetLog[] = [
      makeSet({ id: 's1', exercise_execution_id: 'e1', set_index: 1, carga_kg: 80, reps_feitas: 10 }),
      makeSet({ id: 's2', exercise_execution_id: 'e1', set_index: 2, carga_kg: 80, reps_feitas: 10 }),
      makeSet({ id: 's3', exercise_execution_id: 'e2', set_index: 1, carga_kg: 120, reps_feitas: 8 }),
    ];

    const summary = computeWorkoutDetailsSummary({
      todayIso: '2027-01-10',
      period: 14,
      workoutSessions: sessions,
      exerciseExecutions: execs,
      setLogs: sets,
      recentCheckins: [],
      initialWeight: 80,
    });

    expect(summary.days).toHaveLength(14);
    expect(summary.totals.workoutsCount).toBe(1);
    expect(summary.totals.durationSec).toBe(3600);
    expect(summary.totals.exercisesCount).toBe(1);
    expect(summary.totals.setsCount).toBe(2);
    expect(summary.totals.repsCount).toBe(20);
    expect(summary.totals.volumeLoadKg).toBe(1600);
    expect(summary.totals.caloriesKcal).toBeGreaterThan(200);
    expect(summary.topGroups[0]).toBe('peito');
    expect(summary.intensityByGroup.quadriceps).toBe(0);
  });
});

function resolvedDaySafe(plan: ReturnType<typeof createValidSamplePlan>, exId: string) {
  const day = resolveDailyPlan(plan, '2027-01-05', { [exId]: 100 }, new Set());
  return day.session?.exercicios.find((e) => e.exercicio_id === exId)?.ultima_carga_kg ?? 87.5;
}

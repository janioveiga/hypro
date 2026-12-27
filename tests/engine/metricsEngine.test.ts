import { describe, it, expect } from 'vitest';
import {
  computeE1rmAdjustedRir,
  evaluateSetProximity,
  computeElapsedTimerSec,
  computeReviewAggregates,
} from '@/core/engine/metricsEngine';
import type {
  ActiveTimerSnapshot,
  CardioLog,
  DailyCheckinLog,
  ExerciseExecutionLog,
  HydrationLog,
  MealLog,
  SetLog,
  SleepLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import { createValidSamplePlan } from '../fixtures/samplePlan';

describe('metricsEngine — scientific calculations, proximity, timers & review aggregates', () => {
  it('computes e1RM_ajustado_RIR accurately', () => {
    // 100 * (1 + (8 + 2) / 30) = 133.3333...
    expect(computeE1rmAdjustedRir(100, 8, 2)).toBeCloseTo(133.333, 2);
    expect(computeE1rmAdjustedRir(60, 10, 0)).toBeCloseTo(80, 5);
  });

  it('evaluates real-time set proximity accurately (na_mosca, quase_la, fora_faixa)', () => {
    const target = { repsMin: 8, repsMax: 12, rirMin: 1, rirMax: 2, restSeg: 120 };

    const perfect = evaluateSetProximity(
      { reps_feitas: 10, rir_real: 2, amplitude_rom: 'completa', descanso_real_seg: 125 },
      target
    );
    expect(perfect.status).toBe('na_mosca');
    expect(perfect.score).toBe(100);

    const compromised = evaluateSetProximity(
      { reps_feitas: 10, rir_real: 2, amplitude_rom: 'comprometida', descanso_real_seg: 120 },
      target
    );
    expect(compromised.status).toBe('fora_faixa');

    const offTrack = evaluateSetProximity(
      { reps_feitas: 4, rir_real: 5, amplitude_rom: 'parcial', descanso_real_seg: 30 },
      target
    );
    expect(offTrack.status).toBe('fora_faixa');
    expect(offTrack.score).toBeLessThan(60);
  });

  it('computes elapsed, remaining, and exceeded timer seconds strictly from ISO timestamps across screen locks and pauses', () => {
    const runningTimer: ActiveTimerSnapshot = {
      kind: 'workout_rest',
      ref_id: 'set-1',
      started_at: '2027-01-04T10:00:00.000Z',
      paused_at: null,
      accumulated_paused_ms: 0,
      target_sec: 120,
    };

    // 90s elapsed -> 30s remaining, 0s exceeded
    expect(computeElapsedTimerSec(runningTimer, '2027-01-04T10:01:30.000Z')).toEqual({
      elapsedSec: 90,
      remainingSec: 30,
      exceededSec: 0,
    });

    // 155s elapsed after phone screen lock -> 0s remaining, 35s exceeded
    expect(computeElapsedTimerSec(runningTimer, '2027-01-04T10:02:35.000Z')).toEqual({
      elapsedSec: 155,
      remainingSec: 0,
      exceededSec: 35,
    });

    // Paused cardio timer with 30s accumulated pause
    const pausedCardio: ActiveTimerSnapshot = {
      kind: 'cardio',
      ref_id: 'cardio-1',
      started_at: '2027-01-04T10:00:00.000Z',
      paused_at: '2027-01-04T10:05:00.000Z',
      accumulated_paused_ms: 30_000,
      target_sec: 1500,
    };
    // Even 1 hour later, paused_at freezes elapsed at 300s - 30s = 270s
    expect(computeElapsedTimerSec(pausedCardio, '2027-01-04T11:00:00.000Z')).toEqual({
      elapsedSec: 270,
      remainingSec: 1230,
      exceededSec: 0,
    });
  });

  it('separates missing data (null) from 0 in adherence and averages when logs are absent', () => {
    const plan = createValidSamplePlan();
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
      '2027-01-23'
    );

    expect(agg.nutricao.aderencia_registro_pct).toBe(0);
    expect(agg.nutricao.aderencia_meta_pct).toBeNull();
    expect(agg.nutricao.media_calorias_kcal).toBeNull();
    expect(agg.hidratacao.media_hidratacao_ml).toBeNull();
    expect(agg.hidratacao.aderencia_meta_pct).toBeNull();
    expect(agg.sono.media_sono_horas).toBeNull();
    expect(agg.sono.media_qualidade_sono).toBeNull();
    expect(agg.recuperacao.mediana_fadiga_1_5).toBeNull();
    expect(agg.recuperacao.aderencia_creatina_pct).toBeNull();
    expect(agg.peso.peso_status).toBe('insuficiente_congelar_calorias');
    expect(agg.peso.tendencia_peso_kg_sem).toBeNull();
  });

  it('excludes warmups, skipped sets, concluido_direto, and 1st post-load-jump session from e1RM; separates volume_nao_verificado_series; attributes troca_pontual to executed muscle group without polluting prescribed e1RM', () => {
    const plan = createValidSamplePlan();

    const workoutSessions: WorkoutSessionLog[] = [
      {
        id: 'ws-1',
        date: '2027-01-04',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-04T08:00:00Z',
        finished_at: '2027-01-04T09:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-2',
        date: '2027-01-11',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-11T08:00:00Z',
        finished_at: '2027-01-11T09:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-3',
        date: '2027-01-18',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-18T08:00:00Z',
        finished_at: '2027-01-18T09:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
    ];

    const exerciseExecutions: ExerciseExecutionLog[] = [
      // Session 1: supino_inclinado_halter normal (40kg -> baseline)
      {
        id: 'ex-1-supino',
        session_id: 'ws-1',
        exercicio_id: 'supino_inclinado_halter',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 1,
        ordem_executada: 1,
        concluido_direto: false,
        prescribed_sets: 2,
        prescribed_reps_min: 6,
        prescribed_reps_max: 10,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 150,
      },
      // Session 1: remada_apoiada_peito marked concluido_direto (3 sets -> unverified bucket!)
      {
        id: 'ex-1-remada',
        session_id: 'ws-1',
        exercicio_id: 'remada_apoiada_peito',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 2,
        ordem_executada: 2,
        concluido_direto: true,
        prescribed_sets: 3,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 120,
      },
      // Session 2: supino_inclinado_halter jumps load 40 -> 45 kg (1st post-jump session -> excluded from e1RM!)
      {
        id: 'ex-2-supino',
        session_id: 'ws-2',
        exercicio_id: 'supino_inclinado_halter',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 1,
        ordem_executada: 1,
        concluido_direto: false,
        prescribed_sets: 2,
        prescribed_reps_min: 6,
        prescribed_reps_max: 10,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 150,
      },
      // Session 2: remada_apoiada_peito swapped to remada_curvada_barra (troca pontual! High axial load!)
      {
        id: 'ex-2-remada-swap',
        session_id: 'ws-2',
        exercicio_id: 'remada_apoiada_peito',
        substituted_exercicio_id: 'remada_curvada_barra',
        substitution_reason: 'Máquina ocupada',
        ordem_prescrita: 2,
        ordem_executada: 3, // reordered!
        concluido_direto: false,
        prescribed_sets: 2,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 120,
      },
      // Session 3: supino_inclinado_halter maintains 45 kg (stabilized -> INCLUDED in e1RM!) and hits Double Progression
      {
        id: 'ex-3-supino',
        session_id: 'ws-3',
        exercicio_id: 'supino_inclinado_halter',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 1,
        ordem_executada: 2, // reordered!
        concluido_direto: false,
        prescribed_sets: 2,
        prescribed_reps_min: 6,
        prescribed_reps_max: 10,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 150,
      },
    ];

    const setLogs: SetLog[] = [
      // Session 1 supino: 1 warmup (excluded), 2 working (40kg x 10 @ RIR 2), 1 skipped (excluded), 1 extra
      {
        id: 's1',
        exercise_execution_id: 'ex-1-supino',
        set_index: 1,
        tipo_serie: 'aquecimento',
        status_serie: 'concluida',
        carga_kg: 20,
        reps_feitas: 8,
        rir_real: 6,
        tempo_execucao_serie_seg: 20,
        descanso_real_seg: 60,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-04T08:01:00Z',
        finished_at: '2027-01-04T08:01:20Z',
      },
      {
        id: 's2',
        exercise_execution_id: 'ex-1-supino',
        set_index: 2,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 40,
        reps_feitas: 10,
        rir_real: 2,
        tempo_execucao_serie_seg: 30,
        descanso_real_seg: 150,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-04T08:03:00Z',
        finished_at: '2027-01-04T08:03:30Z',
      },
      {
        id: 's3',
        exercise_execution_id: 'ex-1-supino',
        set_index: 3,
        tipo_serie: 'trabalho',
        status_serie: 'pulada',
        carga_kg: null,
        reps_feitas: null,
        rir_real: null,
        tempo_execucao_serie_seg: null,
        descanso_real_seg: null,
        amplitude_rom: null,
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-04T08:06:00Z',
        finished_at: null,
      },
      {
        id: 's4',
        exercise_execution_id: 'ex-1-supino',
        set_index: 4,
        tipo_serie: 'trabalho',
        status_serie: 'extra',
        carga_kg: 40,
        reps_feitas: 10,
        rir_real: 2,
        tempo_execucao_serie_seg: 30,
        descanso_real_seg: 150,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-04T08:09:00Z',
        finished_at: '2027-01-04T08:09:30Z',
      },
      // Session 2 supino: jump to 45 kg (excluded from e1RM as 1st post-load-jump session)
      {
        id: 's5',
        exercise_execution_id: 'ex-2-supino',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 45,
        reps_feitas: 6,
        rir_real: 1,
        tempo_execucao_serie_seg: 28,
        descanso_real_seg: 150,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-11T08:01:00Z',
        finished_at: '2027-01-11T08:01:28Z',
      },
      // Session 2 remada swapped to remada_curvada_barra (2 sets -> credits costas + synergists + high axial load!)
      {
        id: 's6',
        exercise_execution_id: 'ex-2-remada-swap',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 60,
        reps_feitas: 12,
        rir_real: 1,
        tempo_execucao_serie_seg: 30,
        descanso_real_seg: 120,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-11T08:10:00Z',
        finished_at: '2027-01-11T08:10:30Z',
      },
      {
        id: 's7',
        exercise_execution_id: 'ex-2-remada-swap',
        set_index: 2,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 60,
        reps_feitas: 12,
        rir_real: 1,
        tempo_execucao_serie_seg: 30,
        descanso_real_seg: 120,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-11T08:13:00Z',
        finished_at: '2027-01-11T08:13:30Z',
      },
      // Session 3 supino: 45kg x 10 @ RIR 1 (2 completed sets, full ROM -> Double Progression READY!)
      {
        id: 's8',
        exercise_execution_id: 'ex-3-supino',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 45,
        reps_feitas: 10,
        rir_real: 1,
        tempo_execucao_serie_seg: 32,
        descanso_real_seg: 150,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-18T08:01:00Z',
        finished_at: '2027-01-18T08:01:32Z',
      },
      {
        id: 's9',
        exercise_execution_id: 'ex-3-supino',
        set_index: 2,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 45,
        reps_feitas: 10,
        rir_real: 2,
        tempo_execucao_serie_seg: 32,
        descanso_real_seg: 150,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-18T08:04:00Z',
        finished_at: '2027-01-18T08:04:32Z',
      },
    ];

    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions,
        exerciseExecutions,
        setLogs,
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-23'
    );

    // Verified volume: peito = 2 (ws-1: s2+s4) + 1 (ws-2: s5) + 2 (ws-3: s8+s9) = 5
    expect(agg.volume.volume_direto_verificado_por_grupo.peito).toBe(5);
    // Costas verified = 2 (from remada_curvada_barra swap!) — NOT including the 3 concluido_direto sets!
    expect(agg.volume.volume_direto_verificado_por_grupo.costas).toBe(2);
    // Effective volume: deltoides gets 0.5 * 5 (supino) + 0.5 * 2 (remada_curvada_barra) = 3.5
    expect(agg.volume.volume_efetivo_verificado_por_grupo.deltoides).toBeCloseTo(3.5, 2);
    // High axial load sets: 2 from remada_curvada_barra
    expect(agg.volume.series_carga_axial_alta).toBe(2);
    expect(agg.volume.series_puladas_total).toBe(1);
    expect(agg.volume.series_extras_total).toBe(1);
    // Unverified volume from concluido_direto
    expect(agg.volume.volume_nao_verificado_series).toBe(3);
    expect(agg.volume.volume_nao_verificado_por_grupo.costas).toBe(3);

    // Troca pontual tracked and does NOT pollute prescribed remada_apoiada_peito e1RM or Double Progression
    expect(agg.trocas_pontuais).toHaveLength(1);
    expect(agg.trocas_pontuais[0].executado_exercicio_id).toBe('remada_curvada_barra');
    const remadaMetrics = agg.exercicios['remada_apoiada_peito'];
    expect(remadaMetrics.e1rm_sessoes_incluidas).toHaveLength(0);
    expect(remadaMetrics.pronto_progressao_dupla).toBe(false);

    // Supino: ws-2 (post-load-jump) excluded, ws-1 & ws-3 included, Double Progression READY, reorder flagged
    const supinoMetrics = agg.exercicios['supino_inclinado_halter'];
    expect(supinoMetrics.e1rm_sessoes_excluidas_salto_carga).toBe(1);
    expect(supinoMetrics.e1rm_sessoes_incluidas).toHaveLength(2);
    expect(supinoMetrics.pronto_progressao_dupla).toBe(true);
    expect(supinoMetrics.reordenado_em_sessoes).toBe(1);
  });

  it('blocks Double Progression when any working set has amplitude_rom !== completa and detects intra-set RIR plateau across >= 2 sessions', () => {
    const plan = createValidSamplePlan();

    const workoutSessions: WorkoutSessionLog[] = [
      {
        id: 'w1',
        date: '2027-01-04',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-04T08:00:00Z',
        finished_at: '2027-01-04T09:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'w2',
        date: '2027-01-11',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-11T08:00:00Z',
        finished_at: '2027-01-11T09:00:00Z',
        tempo_total_treino_min: 60,
        override_type_applied: null,
        status: 'completed',
      },
    ];

    const exerciseExecutions: ExerciseExecutionLog[] = [
      {
        id: 'e1',
        session_id: 'w1',
        exercicio_id: 'remada_apoiada_peito',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 2,
        ordem_executada: 2,
        concluido_direto: false,
        prescribed_sets: 3,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 120,
      },
      {
        id: 'e2',
        session_id: 'w2',
        exercicio_id: 'remada_apoiada_peito',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 2,
        ordem_executada: 2,
        concluido_direto: false,
        prescribed_sets: 3,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 120,
      },
    ];

    // 3 consecutive sets with identical 12 reps, 50 kg, RIR 2, rest 120s in BOTH sessions -> RIR plateau!
    // One set in w2 has amplitude_rom: 'parcial' -> blocks Double Progression!
    const makeSet = (
      id: string,
      execId: string,
      idx: number,
      rom: 'completa' | 'parcial' = 'completa'
    ): SetLog => ({
      id,
      exercise_execution_id: execId,
      set_index: idx,
      tipo_serie: 'trabalho',
      status_serie: 'concluida',
      carga_kg: 50,
      reps_feitas: 12,
      rir_real: 2,
      tempo_execucao_serie_seg: 30,
      descanso_real_seg: idx === 1 ? null : 120,
      amplitude_rom: rom,
      fadiga_alta_serie: false,
      dor_0_10: null,
      red_flags: [],
      started_at: '2027-01-04T08:00:00Z',
      finished_at: '2027-01-04T08:00:30Z',
    });

    const setLogs: SetLog[] = [
      makeSet('a1', 'e1', 1),
      makeSet('a2', 'e1', 2),
      makeSet('a3', 'e1', 3),
      makeSet('b1', 'e2', 1),
      makeSet('b2', 'e2', 2, 'parcial'),
      makeSet('b3', 'e2', 3),
    ];

    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions,
        exerciseExecutions,
        setLogs,
        cardioLogs: [],
        mealLogs: [],
        hydrationLogs: [],
        sleepLogs: [],
        dailyCheckins: [],
      },
      '2027-01-04',
      '2027-01-23'
    );

    const remada = agg.exercicios['remada_apoiada_peito'];
    expect(remada.pronto_progressao_dupla).toBe(false);
    expect(remada.plato_intra_series_detectado).toBe(true);
  });

  it('computes OLS weight slope over 28-40d window when >= 3 weigh-ins/wk, plus cardio real min, nutrition/photo %, sleep low quality alert, fatigue median, creatine & >=30% exception freeze', () => {
    const plan = createValidSamplePlan();

    // Generate 4 weeks (28 days: 2027-01-01 to 2027-01-28) with 3 weigh-ins/week (12 total) gaining +0.21 kg/week (0.03 kg/day)
    const dailyCheckins: DailyCheckinLog[] = [];
    const baseMs = Date.UTC(2027, 0, 1);
    for (let day = 0; day < 28; day++) {
      const dateStr = new Date(baseMs + day * 86_400_000).toISOString().slice(0, 10);
      const isWeighInDay = day % 7 === 0 || day % 7 === 2 || day % 7 === 4; // 3/wk
      dailyCheckins.push({
        id: `dc-${day}`,
        date: dateStr,
        fadiga_1_5: day % 2 === 0 ? 2 : 4, // median 3
        nota_excecao_tipo: day < 10 ? 'viagem' : 'nenhuma', // 10/28 = 35.7% >= 30% -> freeze!
        nota_excecao_texto: day < 10 ? 'Viagem a trabalho' : null,
        creatina_tomada: day < 21 ? true : false, // 75%
        peso_jejum_kg: isWeighInDay ? Number((70 + day * 0.03).toFixed(2)) : null,
        cintura_cm: null,
      });
    }

    const cardioLogs: CardioLog[] = [
      {
        id: 'c1',
        date: '2027-01-06',
        is_alternativo: false,
        modalidade: 'Esteira',
        intensidade: 'Z2',
        impacto: 'baixo',
        relacao_treino: 'descanso',
        duracao_meta_min: 25,
        duracao_real_seg: 1500, // 25m
        tempo_prolongado_seg: 300, // +5m
        started_at: '2027-01-06T08:00:00Z',
        finished_at: '2027-01-06T08:30:00Z',
      },
      {
        id: 'c2',
        date: '2027-01-10',
        is_alternativo: true,
        modalidade: 'Futebol recreativo',
        intensidade: 'alta',
        impacto: 'alto',
        relacao_treino: 'descanso',
        duracao_meta_min: 30,
        duracao_real_seg: 2400, // 40m
        tempo_prolongado_seg: 0,
        started_at: '2027-01-10T16:00:00Z',
        finished_at: '2027-01-10T16:40:00Z',
      },
    ];

    const mealLogs: MealLog[] = [
      {
        id: 'm1',
        date: '2027-01-06',
        logged_at: '2027-01-06T12:00:00Z',
        nome_refeicao: 'Almoço',
        carboidrato_g: 200,
        fibras_g: 20,
        proteina_g: 70,
        gordura_g: 30,
        calorias_kcal: 1400,
        origem_registro: 'foto_gemini',
        confianca_ia: 'alta',
        itens: [],
      },
      {
        id: 'm2',
        date: '2027-01-06',
        logged_at: '2027-01-06T20:00:00Z',
        nome_refeicao: 'Jantar',
        carboidrato_g: 210,
        fibras_g: 19,
        proteina_g: 70,
        gordura_g: 36,
        calorias_kcal: 1400,
        origem_registro: 'manual',
        confianca_ia: null,
        itens: [],
      },
    ];

    const hydrationLogs: HydrationLog[] = [
      { id: 'h1', date: '2027-01-06', logged_at: '2027-01-06T10:00:00Z', agua_ml: 1500, modo_registro: 'copos' },
      { id: 'h2', date: '2027-01-06', logged_at: '2027-01-06T18:00:00Z', agua_ml: 1800, modo_registro: 'copos' },
    ];

    // 7 days with low sleep quality (<= 2) -> alerta_qualidade_sono_baixa = true
    const sleepLogs: SleepLog[] = Array.from({ length: 7 }, (_, idx) => ({
      id: `sl-${idx}`,
      date: new Date(baseMs + idx * 86_400_000).toISOString().slice(0, 10),
      horas_sono: 6.5,
      qualidade_sono: 2,
      observacao: null,
    }));

    const agg = computeReviewAggregates(
      plan,
      {
        workoutSessions: [],
        exerciseExecutions: [],
        setLogs: [],
        cardioLogs,
        mealLogs,
        hydrationLogs,
        sleepLogs,
        dailyCheckins,
      },
      '2027-01-01',
      '2027-01-28'
    );

    expect(agg.peso.peso_status).toBe('valido');
    expect(agg.peso.tendencia_peso_kg_sem).toBeCloseTo(0.21, 2);
    expect(agg.cardio.cardio_total_min_real).toBeCloseTo(70, 2); // 25 + 5 + 40
    expect(agg.cardio.cardio_sessoes_alternativas).toBe(1);
    expect(agg.nutricao.media_calorias_kcal).toBe(2800);
    expect(agg.nutricao.media_fibras_g).toBe(39);
    expect(agg.nutricao.pct_refeicoes_foto).toBe(50);
    expect(agg.hidratacao.media_hidratacao_ml).toBe(3300);
    expect(agg.hidratacao.aderencia_meta_pct).toBe(100);
    expect(agg.sono.alerta_qualidade_sono_baixa).toBe(true);
    expect(agg.recuperacao.mediana_fadiga_1_5).toBe(3);
    expect(agg.recuperacao.aderencia_creatina_pct).toBe(75);
    expect(agg.recuperacao.congelar_revisao_por_excecao).toBe(true);
  });
});

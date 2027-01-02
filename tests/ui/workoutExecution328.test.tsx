import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ActiveExerciseRunner } from '@/components/tabs/ActiveExerciseRunner';
import HistoryTab from '@/components/tabs/HistoryTab';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import { resolveDailyPlan, resolvePrescribedSessionForDate } from '@/core/engine/planResolver';
import {
  computeBarbellPlates,
  estimateSetTargetSec,
  evaluateLiveSetPr,
  getEquipmentIncrementSpec,
  getPreviousSessionSets,
} from '@/core/engine/workoutHelpers';
import { WebHyproRepository } from '@/core/storage/webStorageAdapter';
import type { ExerciseExecutionLog, SetLog, WorkoutSessionLog } from '@/core/types/logs';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';

describe('GymBay 3.28 — Workout Execution, Calculators, Live PR & Runner/History Bugfixes', () => {
  let repo: WebHyproRepository;

  beforeEach(async () => {
    repo = new WebHyproRepository({ forceMemory: true });
    setBayGymRepositoryForTesting(repo);
    const plan = createDemoPlanoAtivoV1_1('2027-01-04');
    await repo.savePlanVersion({
      id: 'pv_328',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-04T08:00:00Z',
      next_review_date: null,
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      report_markdown: null,
      summary_diff_markdown: null,
      is_active: true,
    });
    const todayIso = '2027-01-04';
    useBayGymStore.setState({
      initialized: true,
      todayIso,
      activePlan: plan,
      planVersions: await repo.getPlanVersions(),
      resolvedDay: resolveDailyPlan(plan, todayIso),
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      lastWorkingLoads: {},
      activeWorkoutSession: null,
      activeExerciseExecutionId: null,
      activeTimer: null,
      painAdvisories: {},
      doubleProgressionReady: {},
      gamification: {
        id: 'default',
        total_xp: 0,
        level: 1,
        current_streak_days: 0,
        longest_streak_days: 0,
        badges: [],
        last_active_date: null,
      },
      gamificationEvents: [],
    });
  });

  it('computes equipment increments, barbell plates, dynamic set target, and live PRs accurately', () => {
    const barbell = getEquipmentIncrementSpec('supino_reto_barra');
    expect(barbell.kind).toBe('barra');
    expect(barbell.steps).toEqual([1.25, 2.5, 5]);
    expect(barbell.supportsBarbellPlates).toBe(true);

    const dumbbell = getEquipmentIncrementSpec('supino_inclinado_halter');
    expect(dumbbell.kind).toBe('halteres');
    expect(dumbbell.steps).toEqual([1, 2, 2.5]);

    const bw = getEquipmentIncrementSpec('flexao_solo');
    expect(bw.isBodyweight).toBe(true);

    const plates = computeBarbellPlates(85, 20);
    expect(plates?.perSideKg).toBe(32.5);
    expect(plates?.platesPerSide).toEqual([25, 5, 2.5]);
    expect(plates?.remainderKg).toBe(0);

    expect(estimateSetTargetSec(12, 15, 'trabalho')).toBeGreaterThan(
      estimateSetTargetSec(5, 6, 'trabalho')
    );

    const prevSessions: WorkoutSessionLog[] = [
      {
        id: 'ws_prev',
        date: '2027-01-01',
        sessao_id: 'seg_upper_a',
        plan_version: 1,
        started_at: '2027-01-01T10:00:00Z',
        finished_at: '2027-01-01T11:00:00Z',
        tempo_total_treino_min: 60,
        status: 'completed',
        override_type_applied: null,
      },
    ];
    const prevExecs: ExerciseExecutionLog[] = [
      {
        id: 'ex_prev',
        session_id: 'ws_prev',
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
      },
    ];
    const prevSets: SetLog[] = [
      {
        id: 's_prev_1',
        exercise_execution_id: 'ex_prev',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 80,
        reps_feitas: 8,
        rir_real: 2,
        tempo_execucao_serie_seg: 30,
        descanso_real_seg: 120,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-01T10:05:00Z',
        finished_at: '2027-01-01T10:05:30Z',
      },
    ];

    const summary = getPreviousSessionSets('supino_reto_barra', prevSessions, prevExecs, prevSets);
    expect(summary?.sets).toHaveLength(1);
    expect(summary?.maxLoadKg).toBe(80);

    const pr = evaluateLiveSetPr(82.5, 8, summary);
    expect(pr.isLoadPr).toBe(true);
    expect(pr.isE1rmPr).toBe(true);
  });

  it('prevents week/override drift in resolvePrescribedSessionForDate, stops direct-done XP farming, persists running rest on finish, and supports adjustActiveRestTimer + deleteSetLog', async () => {
    const plan = useBayGymStore.getState().activePlan!;
    plan.override_temporario = {
      ativo: true,
      tipo: 'deload',
      data_inicio: '2027-01-04',
      data_fim: '2027-01-04',
      multiplicador_series: 0.5,
      rir_alvo: '3-4',
      auto_reverter: true,
      motivo: 'Deload pontual',
    };
    // Session normally on Tuesday resolved on Monday 2027-01-04 must still receive Monday's override!
    const otherSession = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[1];
    const resolvedOther = resolvePrescribedSessionForDate(plan, '2027-01-04', otherSession.sessao_id);
    expect(resolvedOther?.exercicios[0].rir_alvo_min).toBe(3);

    // Clear override for live session test
    plan.override_temporario.ativo = false;
    const session = await useBayGymStore.getState().startWorkoutSession();
    expect(session).toBeTruthy();
    const exec = useBayGymStore.getState().exerciseExecutions[0];

    // Direct complete -> toggle off -> toggle on must NOT farm XP twice
    await useBayGymStore.getState().completeExerciseDirect(exec.id);
    const xpAfterFirst = useBayGymStore.getState().gamification.total_xp;
    expect(xpAfterFirst).toBe(10);
    await useBayGymStore.getState().completeExerciseDirect(exec.id); // undo
    await useBayGymStore.getState().completeExerciseDirect(exec.id); // re-do
    expect(useBayGymStore.getState().gamification.total_xp).toBe(xpAfterFirst);

    // Start set -> finish set (starts rest) -> log set -> adjust rest -> finish workout persists rest & awards rest bonus
    const exec2 = useBayGymStore.getState().exerciseExecutions[1];
    await useBayGymStore.getState().startSetTimer(exec2.id, 1, 40);
    const restTimer = await useBayGymStore
      .getState()
      .finishSetAndStartRest(exec2.id, 1, exec2.prescribed_rest_seg, 'Ex 2');
    const adjusted = await useBayGymStore.getState().adjustActiveRestTimer(30);
    expect(adjusted?.target_sec).toBe(exec2.prescribed_rest_seg + 30);

    // Backdate rest start to exact prescribed_rest_seg so it is inside [0.8x, 1.25x] range
    useBayGymStore.setState({
      activeTimer: {
        ...adjusted!,
        started_at: new Date(Date.now() - exec2.prescribed_rest_seg * 1000).toISOString(),
      },
    });
    const setRecord: SetLog = {
      id: 'set_rest_test',
      exercise_execution_id: exec2.id,
      set_index: 1,
      tipo_serie: 'trabalho',
      status_serie: 'concluida',
      carga_kg: 50,
      reps_feitas: 10,
      rir_real: 2,
      tempo_execucao_serie_seg: 35,
      descanso_real_seg: null,
      amplitude_rom: 'completa',
      fadiga_alta_serie: false,
      dor_0_10: null,
      red_flags: [],
      started_at: restTimer.started_at,
      finished_at: restTimer.started_at,
    };
    await useBayGymStore
      .getState()
      .logSet(setRecord, { rirMin: 1, rirMax: 2, restSeg: exec2.prescribed_rest_seg });

    // Also test deleteSetLog on an extra set before completing
    await useBayGymStore.getState().logSet(
      { ...setRecord, id: 'set_to_delete', set_index: 2, status_serie: 'extra' },
      { rirMin: 1, rirMax: 2, restSeg: exec2.prescribed_rest_seg }
    );
    expect(useBayGymStore.getState().setLogs).toHaveLength(2);
    await useBayGymStore.getState().deleteSetLog('set_to_delete');
    expect(useBayGymStore.getState().setLogs).toHaveLength(1);

    const xpBeforeFinish = useBayGymStore.getState().gamification.total_xp;
    await useBayGymStore.getState().finishWorkoutSession();
    const persistedSet = useBayGymStore.getState().setLogs.find((s) => s.id === 'set_rest_test');
    expect(persistedSet?.descanso_real_seg).toBeGreaterThanOrEqual(exec2.prescribed_rest_seg - 2);
    // +7 rest-in-range bonus + 25 workout completion bonus = +32 XP
    expect(useBayGymStore.getState().gamification.total_xp).toBe(xpBeforeFinish + 32);

    // Completed session blocks deleteSetLog
    await useBayGymStore.getState().deleteSetLog('set_rest_test');
    expect(useBayGymStore.getState().setLogs).toHaveLength(1);
  });

  it('does not inherit original loads/warmups on swapped exercise and keeps logging form intact when clicking Encerrar descanso', async () => {
    const plan = useBayGymStore.getState().activePlan!;
    const resolved = resolveDailyPlan(plan, '2027-01-04', { supino_inclinado_halter: 40 });
    const prescribed = resolved.session!.exercicios[0];

    const session: WorkoutSessionLog = {
      id: 'ws_swap',
      date: '2027-01-04',
      sessao_id: resolved.session!.sessao_id,
      plan_version: 1,
      started_at: '2027-01-04T10:00:00Z',
      finished_at: null,
      tempo_total_treino_min: null,
      status: 'in_progress',
      override_type_applied: null,
    };
    const swappedExec: ExerciseExecutionLog = {
      id: 'exec_swap',
      session_id: session.id,
      exercicio_id: prescribed.exercicio_id,
      substituted_exercicio_id: 'flexao_solo',
      substitution_reason: 'Banco ocupado',
      ordem_prescrita: 1,
      ordem_executada: 1,
      concluido_direto: false,
      prescribed_sets: 3,
      prescribed_reps_min: 8,
      prescribed_reps_max: 12,
      prescribed_rir_min: 1,
      prescribed_rir_max: 2,
      prescribed_rest_seg: 90,
    };

    const restStart = new Date(Date.now() - 20_000).toISOString();
    useBayGymStore.setState({
      workoutSessions: [session],
      activeWorkoutSession: session,
      exerciseExecutions: [swappedExec],
      lastWorkingLoads: { [prescribed.exercicio_id]: 40 },
      activeTimer: {
        kind: 'workout_rest',
        ref_id: `${swappedExec.id}:1`,
        started_at: restStart,
        paused_at: null,
        accumulated_paused_ms: 0,
        target_sec: 90,
      },
    });

    render(
      <ActiveExerciseRunner
        execution={swappedExec}
        prescribed={prescribed}
        incluirCalibracaoRir={false}
        onClose={() => {}}
      />
    );

    // Must NOT inherit 40kg or 20kg warmup from original exercise!
    const loadInput = screen.getByLabelText(/Sobrecarga adicional em quilogramas/i) as HTMLInputElement;
    expect(loadInput.value).toBe('0');

    // Type custom load & reps while rest is running, then click "Encerrar descanso"
    fireEvent.change(loadInput, { target: { value: '12.5' } });
    const repsInput = screen.getByLabelText(/Repetições feitas/i) as HTMLInputElement;
    fireEvent.change(repsInput, { target: { value: '14' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Encerrar descanso/i }));
    });

    // Form values MUST remain preserved!
    expect(loadInput.value).toBe('12.5');
    expect(repsInput.value).toBe('14');
  });

  it('allows clearing optional numeric fields back to null in HistoryTab', async () => {
    const checkin = {
      id: 'chk_1',
      date: '2027-01-04',
      fadiga_1_5: 3 as const,
      nota_excecao_tipo: 'nenhuma' as const,
      nota_excecao_texto: null,
      creatina_tomada: true,
      peso_jejum_kg: 80.5,
      cintura_cm: 85,
    };
    await repo.saveDailyCheckin(checkin);
    useBayGymStore.setState({
      recentCheckins: [checkin],
      todayCheckin: checkin,
    });

    render(<HistoryTab />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar registro' }));
    const weightInput = screen.getByLabelText('Peso em quilogramas') as HTMLInputElement;
    expect(weightInput.required).toBe(false);
    fireEvent.change(weightInput, { target: { value: '' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    });

    await waitFor(() => {
      expect(useBayGymStore.getState().recentCheckins[0].peso_jejum_kg).toBeNull();
    });
  });
});

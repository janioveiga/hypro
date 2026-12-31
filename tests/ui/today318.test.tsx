import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DailyOverview } from '@/components/DayCards';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import { defaults as monitoringDefaults } from '@/core/storage/monitoring';
import { saveMonitoring } from '@/components/settings/useMonitoring';
import { accountStorageName } from '@/core/storage/localAccounts';
import type { ExerciseExecutionLog } from '@/core/types/logs';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

const CALORIES_KEY = accountStorageName('gymbay.showCalories');

function resetDemoStore() {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  const plan = createValidSamplePlan();
  const day = resolveDailyPlan(plan, '2027-01-04');
  useBayGymStore.setState({
    initialized: true,
    loading: false,
    error: null,
    activeTab: 'treino',
    selectedAvatarId: 'care',
    hasAiKey: false,
    userProfile: null,
    activePlan: plan,
    planVersions: [],
    resolvedDay: day,
    selectedSessionId: null,
    todayIso: '2027-01-04',
    disabledExercises: [],
    lastWorkingLoads: {},
    workoutSessions: [],
    exerciseExecutions: [],
    setLogs: [],
    activeWorkoutSession: null,
    activeExerciseExecutionId: null,
    activeTimer: null,
    painAdvisories: {},
    doubleProgressionReady: {},
    todayCardioLogs: [],
    allCardioLogs: [],
    todayMeals: [],
    yesterdayMeals: [],
    allMealLogs: [],
    mealFavorites: [],
    pendingAiQueue: [],
    todayHydrationLogs: [],
    allHydrationLogs: [],
    todaySleepLog: null,
    recentSleepLogs: [],
    todayCheckin: null,
    recentCheckins: [],
    gamification: createDefaultGamificationState(),
    gamificationEvents: [],
    avatarInsights: [],
    themeMode: 'turbo',
    reviewDue: false,
    settingsOpen: false,
    reviewOpen: false,
    pendingPlanProposal: null,
  } as Partial<ReturnType<typeof useBayGymStore.getState>>);
  return { plan, day };
}

function makeExecutions(
  wsId: string,
  session: { exercicios: Array<{ exercicio_id: string; series_alvo?: number; series_validas_base: number; reps_alvo_min: number; reps_alvo_max: number; rir_alvo_min: number; rir_alvo_max: number; descanso_alvo_seg: number }> },
  extra?: (i: number) => Partial<ExerciseExecutionLog>
): ExerciseExecutionLog[] {
  return session.exercicios.map((ex, i) => ({
    id: `exec-${wsId}-${i}`,
    session_id: wsId,
    exercicio_id: ex.exercicio_id,
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: i + 1,
    ordem_executada: i + 1,
    concluido_direto: false,
    prescribed_sets: ex.series_alvo ?? ex.series_validas_base,
    prescribed_reps_min: ex.reps_alvo_min,
    prescribed_reps_max: ex.reps_alvo_max,
    prescribed_rir_min: ex.rir_alvo_min,
    prescribed_rir_max: ex.rir_alvo_max,
    prescribed_rest_seg: ex.descanso_alvo_seg,
    ...extra?.(i),
  }));
}

describe('GymBay 3.18 Hoje (B1–B6)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoStore();
    act(() => saveMonitoring({ ...monitoringDefaults }));
    window.localStorage.setItem(CALORIES_KEY, 'true');
    window.dispatchEvent(new Event('gymbay:restore-settings'));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setBayGymRepositoryForTesting(null);
  });

  it('B1: places workout hero before WeeklyFocus and unified panel in DOM reading order', () => {
    const { container } = render(<WorkoutTab />);
    const hero = container.querySelector('.hoje-hero')!;
    const aside = container.querySelector('.hoje-aside')!;
    const exercises = container.querySelector('.hoje-exercises')!;
    expect(hero.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aside.compareDocumentPosition(exercises) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Exercícios de hoje' })).toBeInTheDocument();
  });

  it('B2: resumes last opened exercise persisted for the active session across reloads', async () => {
    const { plan, day } = resetDemoStore();
    const session = day.session!;
    const wsId = 'ws-reload-318';
    const execs = makeExecutions(wsId, session);
    window.localStorage.setItem(
      accountStorageName('gymbay.lastExercise.v1'),
      JSON.stringify({ sessionId: wsId, executionId: execs[1].id })
    );
    const openSpy = vi.spyOn(useBayGymStore.getState(), 'openExerciseRunner');
    useBayGymStore.setState({
      activeWorkoutSession: {
        id: wsId,
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: session.sessao_id,
        status: 'in_progress',
        started_at: '2027-01-04T10:00:00.000Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
      exerciseExecutions: execs,
    });
    render(<WorkoutTab />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Continuar treino$/i }));
    });
    expect(openSpy).toHaveBeenCalledWith(execs[1].id);
  });

  it('B2: handles all exercises finished in an in-progress session by offering Finalizar treino', () => {
    const { plan, day } = resetDemoStore();
    const session = day.session!;
    const wsId = 'ws-finish-318';
    const execs = makeExecutions(wsId, session, () => ({
      encerramento: { tipo: 'concluido', registrado_em: '2027-01-04T10:40:00.000Z' },
    }));
    const finishSpy = vi.spyOn(useBayGymStore.getState(), 'finishWorkoutSession').mockResolvedValue();
    useBayGymStore.setState({
      activeWorkoutSession: {
        id: wsId,
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: session.sessao_id,
        status: 'in_progress',
        started_at: '2027-01-04T10:00:00.000Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
      exerciseExecutions: execs,
    });
    render(<WorkoutTab />);
    const btn = screen.getByRole('button', { name: /^Finalizar treino$/i });
    fireEvent.click(btn);
    expect(finishSpy).toHaveBeenCalledTimes(1);
  });

  it('B2: handles swapped workout, empty session, rest day with cardio and completed session cleanly', () => {
    const { plan, day } = resetDemoStore();
    const setTabSpy = vi.spyOn(useBayGymStore.getState(), 'setActiveTab');

    // Empty session
    const emptyPlan = structuredClone(plan);
    emptyPlan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios = [];
    const emptyDay = resolveDailyPlan(emptyPlan, '2027-01-04');
    useBayGymStore.setState({ activePlan: emptyPlan, resolvedDay: emptyDay, selectedSessionId: null });
    const { rerender } = render(<WorkoutTab />);
    expect(screen.getByText(/ainda não tem exercícios cadastrados/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Abrir Protocolo/i }));
    expect(setTabSpy).toHaveBeenCalledWith('protocolo');

    // Rest day with cardio prescribed
    useBayGymStore.setState({
      activePlan: plan,
      resolvedDay: { ...day, tipoDia: 'descanso_cardio', session: null, cardioPrescribedToday: true },
      selectedSessionId: null,
    });
    rerender(<WorkoutTab />);
    expect(screen.getByText('Dia de descanso')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Abrir Cardio/i }));
    expect(setTabSpy).toHaveBeenCalledWith('cardio');

    // Swapped workout does not inherit another session's completed status
    const altSession = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[1];
    useBayGymStore.setState({
      resolvedDay: day,
      selectedSessionId: altSession.sessao_id,
      activeWorkoutSession: {
        id: 'ws-other',
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: day.session!.sessao_id,
        status: 'completed',
        started_at: '2027-01-04T09:00:00.000Z',
        finished_at: '2027-01-04T09:45:00.000Z',
        tempo_total_treino_min: 45,
        override_type_applied: null,
      },
    });
    rerender(<WorkoutTab />);
    expect(screen.getByRole('button', { name: /^Iniciar treino$/i })).toBeInTheDocument();
  });

  it('B2: prioritizes activeTimer over lastOpened, handles rest without cardio, allDisabled, and switching B(in_progress) -> A(completed) without duplicating A', async () => {
    const { plan, day } = resetDemoStore();
    const sessionA = day.session!;
    const sessionB = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[1];
    const execsA = makeExecutions('ws-a', sessionA);
    const execsB = makeExecutions('ws-b', sessionB);
    const ensureSpy = vi.spyOn(useBayGymStore.getState(), 'ensureActiveWorkoutSession');
    const openSpy = vi.spyOn(useBayGymStore.getState(), 'openExerciseRunner');

    // Timer beats lastOpened
    window.localStorage.setItem(
      accountStorageName('gymbay.lastExercise.v1'),
      JSON.stringify({ sessionId: 'ws-a', executionId: execsA[0].id })
    );
    useBayGymStore.setState({
      activeWorkoutSession: {
        id: 'ws-a',
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: sessionA.sessao_id,
        status: 'in_progress',
        started_at: '2027-01-04T09:00:00.000Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
      exerciseExecutions: execsA,
      activeTimer: {
        kind: 'workout_rest',
        ref_id: `${execsA[2].id}:1`,
        started_at: new Date().toISOString(),
        paused_at: null,
        accumulated_paused_ms: 0,
        target_sec: 90,
      },
    });
    const { rerender, container } = render(<WorkoutTab />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Continuar treino$/i }));
    });
    expect(openSpy).toHaveBeenCalledWith(execsA[2].id);

    // Switching back from B (in_progress) to completed A uses A's executions and does NOT create duplicate session A
    useBayGymStore.setState({
      selectedSessionId: sessionA.sessao_id,
      workoutSessions: [
        {
          id: 'ws-a-done',
          date: '2027-01-04',
          plan_version: plan.versao,
          sessao_id: sessionA.sessao_id,
          status: 'completed',
          started_at: '2027-01-04T08:00:00.000Z',
          finished_at: '2027-01-04T08:40:00.000Z',
          tempo_total_treino_min: 40,
          override_type_applied: null,
        },
        {
          id: 'ws-b',
          date: '2027-01-04',
          plan_version: plan.versao,
          sessao_id: sessionB.sessao_id,
          status: 'in_progress',
          started_at: '2027-01-04T11:00:00.000Z',
          finished_at: null,
          tempo_total_treino_min: null,
          override_type_applied: null,
        },
      ],
      activeWorkoutSession: {
        id: 'ws-b',
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: sessionB.sessao_id,
        status: 'in_progress',
        started_at: '2027-01-04T11:00:00.000Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
      exerciseExecutions: [
        ...makeExecutions('ws-a-done', sessionA),
        ...execsB,
      ],
      activeTimer: null,
    });
    rerender(<WorkoutTab />);
    expect(container.querySelector('.session')).toHaveAttribute('data-finished', 'true');
    expect(screen.getByText(/Treino concluído/i)).toBeInTheDocument();
    openSpy.mockClear();
    ensureSpy.mockClear();
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Ver séries/i })[0]);
    });
    expect(ensureSpy).not.toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledWith(`exec-ws-a-done-0`);

    // All disabled
    useBayGymStore.setState({
      activeWorkoutSession: null,
      workoutSessions: [],
      exerciseExecutions: [],
      disabledExercises: sessionA.exercicios.map((e) => ({
        exercicio_id: e.exercicio_id,
        disabled_at: '2027-01-04T09:00:00.000Z',
        motivo: 'manual',
      })),
    });
    rerender(<WorkoutTab />);
    expect(screen.getByText(/Todos os exercícios desta sessão estão desativados/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Iniciar|Finalizar) treino$/i })).toBeNull();

    // Rest day without cardio
    useBayGymStore.setState({
      resolvedDay: { ...day, tipoDia: 'descanso_total', session: null, cardioPrescribedToday: false },
      selectedSessionId: null,
      disabledExercises: [],
    });
    rerender(<WorkoutTab />);
    expect(screen.getByText('Dia de descanso')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Abrir Cardio/i })).toBeNull();
  });

  it('B3/B4/B5: unifies 0–4 items with discrete progress bars and individual navigation actions', () => {
    const setTabSpy = vi.spyOn(useBayGymStore.getState(), 'setActiveTab');
    const { container } = render(<DailyOverview training={true} />);

    // 4 items (Água + Proteína + Sono + Saldo estimado) even during active training
    expect(container.querySelector('.today-panel')?.getAttribute('data-items')).toBe('4');
    expect(container.querySelectorAll('.habit-progress[role="progressbar"]')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Ver meta de água' }));
    expect(setTabSpy).toHaveBeenCalledWith('agua');

    // 2 items
    act(() => saveMonitoring({ ...monitoringDefaults, waterToday: true, proteinToday: false, sleepToday: false, focusToday: false }));
    expect(container.querySelector('.today-panel')?.getAttribute('data-items')).toBe('2');

    // 0 items (also calories hidden)
    act(() => {
      window.localStorage.setItem(CALORIES_KEY, 'false');
      window.dispatchEvent(new Event('gymbay:restore-settings'));
      saveMonitoring({ ...monitoringDefaults, waterToday: false, proteinToday: false, sleepToday: false, focusToday: false });
    });
    expect(container.querySelector('.today-panel')).toBeNull();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '@/App';
import { DailyOverview } from '@/components/DayCards';
import { WeeklyFocus } from '@/components/WeeklyFocus';
import { ActiveExerciseRunner } from '@/components/tabs/ActiveExerciseRunner';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { weeklyFocus } from '@/core/engine/focus';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import { defaults as monitoringDefaults } from '@/core/storage/monitoring';
import { saveMonitoring } from '@/components/settings/useMonitoring';
import type { ExerciseExecutionLog } from '@/core/types/logs';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/components/avatar/Baymax3DCompanion', () => ({
  Baymax3DCompanion: () => <div data-testid="baymax-3d-mock" />,
}));

function resetDemoStore(): WebHyproRepository {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: false,
    loading: false,
    error: null,
    activeTab: 'treino',
    selectedAvatarId: 'care',
    hasAiKey: false,
    userProfile: null,
    activePlan: null,
    planVersions: [],
    resolvedDay: null,
    selectedSessionId: null,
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
    painAdvisoriesReady: undefined,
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
  return repo;
}

function buildRunner() {
  const plan = createValidSamplePlan();
  const day = resolveDailyPlan(plan, '2027-01-04');
  const prescribed = day.session!.exercicios[0];
  const execution: ExerciseExecutionLog = {
    id: 'fix316-exec',
    session_id: 'fix316-session',
    exercicio_id: prescribed.exercicio_id,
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
  useBayGymStore.setState({
    activePlan: plan,
    resolvedDay: day,
    activeTimer: null,
    setLogs: [],
    exerciseExecutions: [execution],
    workoutSessions: [],
    activeWorkoutSession: null,
    painAdvisories: {},
    lastWorkingLoads: { [prescribed.exercicio_id]: 22.5 },
  });
  return { execution, prescribed };
}

describe('GymBay 3.16 fixes (E1–E7)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setBayGymRepositoryForTesting(null);
  });

  it('E1/E4/E5/E6: renders single-line comma ±2,5 buttons preserving decimals, ROM options, custom fatigue checkbox and primary non-red selection cues', () => {
    const { execution, prescribed } = buildRunner();
    render(
      <ActiveExerciseRunner
        execution={execution}
        prescribed={prescribed}
        incluirCalibracaoRir={false}
        onClose={() => {}}
      />
    );

    // E6: active set slot uses primary selection marker & data-selected, never hardcoded Armor Red bg-[#E63946]
    const firstSlot = screen.getByRole('button', { name: /Aquecimento 1/i });
    expect(firstSlot).toHaveAttribute('aria-pressed', 'true');
    expect(firstSlot).toHaveAttribute('data-selected', 'true');
    expect(firstSlot.className).not.toContain('bg-[#E63946]');
    expect(firstSlot.querySelector('.selection-cue')).toBeTruthy();

    // Switch to working set to expose RIR buttons
    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));

    // E1: single-line -2,5 / +2,5 with comma decimal and decimal preservation (including 3 decimals)
    const dec = screen.getByRole('button', { name: 'Diminuir carga em 2,5 quilogramas' });
    const inc = screen.getByRole('button', { name: 'Aumentar carga em 2,5 quilogramas' });
    expect(dec.textContent?.trim()).toBe('−2,5');
    expect(inc.textContent?.trim()).toBe('+2,5');
    expect(dec.className).toContain('load-step-btn');
    expect(inc.className).toContain('load-step-btn');

    const input = screen.getByLabelText('Carga em quilogramas') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12.125' } });
    fireEvent.click(inc);
    expect(input.value).toBe('14.625');
    fireEvent.click(dec);
    expect(input.value).toBe('12.125');

    // E6: active RIR button uses primary selection, not bg-[#E63946], with non-color cue
    const rirGroup = screen.getByRole('group', { name: /Repetições em reserva/i });
    const activeRir = within(rirGroup)
      .getAllByRole('button')
      .find((b) => b.getAttribute('aria-pressed') === 'true')!;
    expect(activeRir.className).not.toContain('bg-[#E63946]');
    expect(activeRir).toHaveAttribute('data-selected', 'true');
    expect(activeRir.querySelector('.selection-cue')).toBeTruthy();

    // E4: ROM options use balanced .rom-options container with 3 buttons
    const romGroup = screen.getByRole('group', { name: 'Amplitude de movimento' });
    const romGrid = romGroup.querySelector('.rom-options');
    expect(romGrid).toBeTruthy();
    expect(within(romGrid as HTMLElement).getAllByRole('button')).toHaveLength(3);

    // E5: semantic checkbox with custom visual class wrapped in label
    const fatigue = screen.getByLabelText('Senti muita fadiga nesta série') as HTMLInputElement;
    expect(fatigue.type).toBe('checkbox');
    expect(fatigue.className).toContain('fatigue-checkbox');
    expect(fatigue.closest('label')?.className).toContain('fatigue-toggle');
    fireEvent.click(fatigue);
    expect(fatigue.checked).toBe(true);
  });

  it('E2: hero Iniciar treino starts the workout once, switches to Continuar treino, and opens the first pending exercise', async () => {
    const spy = vi.spyOn(useBayGymStore.getState(), 'startWorkoutSession');
    render(<App />);
    const demoBtn = await screen.findByRole('button', { name: /Explorar o treino de exemplo/i });
    fireEvent.click(demoBtn);
    await screen.findByText('Foco da semana');

    if (!screen.queryByRole('button', { name: /^Iniciar treino$/i })) {
      fireEvent.click(screen.getByText('Escolher treino'));
      fireEvent.click(screen.getByRole('button', { name: /Push/i }));
    }

    const heroStart = await screen.findByRole('button', { name: /^Iniciar treino$/i });
    spy.mockClear();
    await act(async () => {
      fireEvent.click(heroStart);
      fireEvent.click(heroStart);
    });
    expect(spy).toHaveBeenCalledTimes(1);
    const continueBtn = await screen.findByRole('button', { name: /^Continuar treino$/i });
    await act(async () => {
      fireEvent.click(continueBtn);
    });
    expect(await screen.findByRole('button', { name: /Voltar para lista de exercícios/i })).toBeInTheDocument();
  });

  it('E2: Continuar treino skips closed exercises and prioritizes the active timer exercise', async () => {
    const plan = createValidSamplePlan();
    const day = resolveDailyPlan(plan, '2027-01-04');
    const session = day.session!;
    const wsId = 'ws-316';
    const ex0 = session.exercicios[0];
    const ex1 = session.exercicios[1];
    const ex2 = session.exercicios[2];
    const executions: ExerciseExecutionLog[] = [ex0, ex1, ex2].map((ex, i) => ({
      id: `exec-316-${i}`,
      session_id: wsId,
      exercicio_id: ex.exercicio_id,
      substituted_exercicio_id: null,
      substitution_reason: null,
      ordem_prescrita: i + 1,
      ordem_executada: i + 1,
      concluido_direto: false,
      encerramento: i === 0 ? { tipo: 'antecipado', registrado_em: '2027-01-04T10:05:00.000Z' } : undefined,
      prescribed_sets: ex.series_alvo,
      prescribed_reps_min: ex.reps_alvo_min,
      prescribed_reps_max: ex.reps_alvo_max,
      prescribed_rir_min: ex.rir_alvo_min,
      prescribed_rir_max: ex.rir_alvo_max,
      prescribed_rest_seg: ex.descanso_alvo_seg,
    }));
    const openSpy = vi.spyOn(useBayGymStore.getState(), 'openExerciseRunner');
    useBayGymStore.setState({
      initialized: true,
      activePlan: plan,
      resolvedDay: day,
      selectedSessionId: session.sessao_id,
      todayIso: '2027-01-04',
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
      exerciseExecutions: executions,
      activeTimer: {
        kind: 'workout_rest',
        ref_id: 'exec-316-2:1',
        started_at: new Date().toISOString(),
        paused_at: null,
        accumulated_paused_ms: 0,
        target_sec: 90,
      },
    });
    const { WorkoutTab } = await import('@/components/tabs/WorkoutTab');
    render(<WorkoutTab />);
    const cont = screen.getByRole('button', { name: /^Continuar treino$/i });
    await act(async () => {
      fireEvent.click(cont);
    });
    expect(openSpy).toHaveBeenCalledWith('exec-316-2');
  });

  it('E2: hero failure displays a single role="alert" without duplicating on the exercise card', async () => {
    const plan = createValidSamplePlan();
    const day = resolveDailyPlan(plan, '2027-01-04');
    const session = day.session!;
    const startSpy = vi
      .spyOn(useBayGymStore.getState(), 'startWorkoutSession')
      .mockRejectedValueOnce(new Error('disk full'));
    useBayGymStore.setState({
      initialized: true,
      activePlan: plan,
      resolvedDay: day,
      selectedSessionId: session.sessao_id,
      todayIso: '2027-01-04',
      activeWorkoutSession: null,
      exerciseExecutions: [],
    });
    const { WorkoutTab } = await import('@/components/tabs/WorkoutTab');
    render(<WorkoutTab />);
    const heroStart = screen.getByRole('button', { name: /^Iniciar treino$/i });
    await act(async () => {
      fireEvent.click(heroStart);
    });
    expect(startSpy).toHaveBeenCalledTimes(1);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent('iniciar o treino');
  });

  it('E3: DayCards exposes exact data-count for 3, 2, 1 habits and omits container when 0 enabled', () => {
    const plan = createValidSamplePlan();
    const day = resolveDailyPlan(plan, '2027-01-04');
    useBayGymStore.setState({ activePlan: plan, resolvedDay: day, todayIso: '2027-01-04' });

    const { container } = render(<DailyOverview training={false} />);
    expect(container.querySelector('.day-cards')?.getAttribute('data-count')).toBe('3');

    act(() => saveMonitoring({ ...monitoringDefaults, waterToday: true, proteinToday: false, sleepToday: true }));
    expect(container.querySelector('.day-cards')?.getAttribute('data-count')).toBe('2');

    act(() => saveMonitoring({ ...monitoringDefaults, waterToday: false, proteinToday: true, sleepToday: false }));
    expect(container.querySelector('.day-cards')?.getAttribute('data-count')).toBe('1');

    act(() => saveMonitoring({ ...monitoringDefaults, waterToday: false, proteinToday: false, sleepToday: false }));
    expect(container.querySelector('.day-cards')).toBeNull();
  });

  it('E7: WeeklyFocus preserves exact computed average and 80% qualification label', () => {
    const plan = createValidSamplePlan();
    const day = resolveDailyPlan(plan, '2027-01-04');
    useBayGymStore.setState({
      activePlan: plan,
      resolvedDay: day,
      todayIso: '2027-01-04',
      todayHydrationLogs: [],
      todayMeals: [],
      todaySleepLog: null,
    });
    const expected = weeklyFocus(useBayGymStore.getState());
    render(<WeeklyFocus />);
    const pctText = expected.average === null ? '—' : `${Math.round(expected.average * 100)}%`;
    expect(screen.getByText(pctText)).toBeInTheDocument();
    expect(screen.getByText(/80% do protocolo/i)).toBeInTheDocument();
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { App } from '@/App';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { WebHyproRepository, exportBackupJson } from '@/core/storage';
import { validateBackupRelationships } from '@/core/storage/backupRecords';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';

async function seedStoreForToday(dateIso = '2027-01-04') {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  const plan = createValidSamplePlan();
  const planRecord = {
    id: `plan_v${plan.versao}`,
    version: plan.versao,
    schema_version: plan.schema_version,
    created_at: '2027-01-04T08:00:00.000Z',
    next_review_date: plan.data_proxima_revisao,
    trigger_event: 'planejamento_inicial' as const,
    plan_json: JSON.stringify(plan),
    report_markdown: '',
    summary_diff_markdown: '',
    is_active: true,
  };
  await repo.savePlanVersion(planRecord);
  const day = resolveDailyPlan(plan, dateIso);
  const session = day.session!;
  useBayGymStore.setState({
    initialized: true,
    loading: false,
    error: null,
    activeTab: 'treino',
    activePlan: plan,
    planVersions: [planRecord],
    todayIso: dateIso,
    resolvedDay: day,
    selectedSessionId: session.sessao_id,
    workoutSessions: [],
    activeWorkoutSession: null,
    exerciseExecutions: [],
    setLogs: [],
    activeExerciseExecutionId: null,
    ephemeralPracticeExerciseId: null,
    activeTimer: null,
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
    lastWorkingLoads: {},
    painAdvisories: {},
    doubleProgressionReady: {},
  });
  return { repo, plan, day, session };
}

describe('GymBay 3.23 — Global Workout Timer, Pause, Interrupt & Ephemeral Practice Mode', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts workout via hero button, displays global WorkoutSessionBar across tabs, pauses/resumes, and interrupts with irreversible confirmation', async () => {
    const { repo } = await seedStoreForToday('2027-01-04');
    render(<App />);

    // Hero CTA says "Iniciar treino" and global bar is NOT shown yet
    const startBtn = await screen.findByRole('button', { name: /^Iniciar treino$/i });
    expect(screen.queryByRole('region', { name: /Cronômetro do treino/i })).not.toBeInTheDocument();

    // Clicking "Iniciar treino" starts the session without jumping into exercise runner
    await act(async () => {
      fireEvent.click(startBtn);
    });

    const bar = await screen.findByRole('region', { name: /Cronômetro do treino/i });
    expect(bar).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Voltar para lista de exercícios/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Continuar treino$/i })).toBeInTheDocument();

    // Bar stays visible when navigating to another tab (Métricas)
    fireEvent.click(screen.getByRole('button', { name: /^Métricas$/i }));
    expect(screen.getByRole('region', { name: /Cronômetro do treino/i })).toBeInTheDocument();

    // Pause and resume from the global bar
    const pauseBtn = within(bar).getByRole('button', { name: /Pausar/i });
    await act(async () => {
      fireEvent.click(pauseBtn);
    });
    expect(useBayGymStore.getState().activeWorkoutSession?.paused_at).toBeTruthy();
    const resumeBtn = within(bar).getByRole('button', { name: /Retomar/i });
    await act(async () => {
      fireEvent.click(resumeBtn);
    });
    expect(useBayGymStore.getState().activeWorkoutSession?.paused_at).toBeNull();

    // Award a set XP via completeExerciseDirect to test rollback on interrupt
    const exec = useBayGymStore.getState().exerciseExecutions[0];
    await act(async () => {
      await useBayGymStore.getState().completeExerciseDirect(exec.id);
    });
    expect(useBayGymStore.getState().gamification.total_xp).toBe(10);

    // Click Interromper -> opens native <dialog> warning irreversible loss + XP rollback
    const interruptBtn = within(bar).getByRole('button', { name: /Interromper/i });
    fireEvent.click(interruptBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/todos os dados/i);
    expect(dialog).toHaveTextContent(/XP|pontos/i);

    // Cancel via Cancelar keeps session intact
    fireEvent.click(within(dialog).getByRole('button', { name: /Cancelar/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useBayGymStore.getState().activeWorkoutSession?.status).toBe('in_progress');

    // Reopen and confirm irreversible interrupt
    fireEvent.click(within(bar).getByRole('button', { name: /Interromper/i }));
    const confirmDialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.click(within(confirmDialog).getByRole('button', { name: /Interromper e apagar/i }));
    });

    expect(screen.queryByRole('region', { name: /Cronômetro do treino/i })).not.toBeInTheDocument();
    expect(useBayGymStore.getState().activeWorkoutSession).toBeNull();
    expect(useBayGymStore.getState().gamification.total_xp).toBe(0);
    expect(await repo.getWorkoutSessions()).toHaveLength(0);
  });

  it('warns explicitly when starting a set without starting the workout, and supports ephemeral zero-DB-write mode', async () => {
    const { repo } = await seedStoreForToday('2027-01-04');
    render(<WorkoutTab />);

    // Click "Iniciar" on first exercise card without starting workout first
    const cardStartButtons = screen.getAllByRole('button', { name: /^Iniciar$/i });
    fireEvent.click(cardStartButtons[0]);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/essa série não será registrada no banco/i);
    expect(within(dialog).getByRole('button', { name: /^Iniciar treino$/i })).toBeInTheDocument();
    const practiceBtn = within(dialog).getByRole('button', {
      name: /Iniciar série sem registrar o treino/i,
    });
    expect(practiceBtn).toBeInTheDocument();

    // Choose ephemeral practice mode
    fireEvent.click(practiceBtn);

    // Runner opens with prominent non-persistence banner
    expect(screen.getByRole('button', { name: /Voltar para lista de exercícios/i })).toBeInTheDocument();
    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toHaveTextContent(/não será registrada no banco/i);

    // Run local set timer -> finish -> save set in memory
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Iniciar série$/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Finalizar série e iniciar descanso/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar /i }));
    });

    // Zero writes to store or DB!
    const s = useBayGymStore.getState();
    expect(s.activeWorkoutSession).toBeNull();
    expect(s.workoutSessions).toHaveLength(0);
    expect(s.exerciseExecutions).toHaveLength(0);
    expect(s.setLogs).toHaveLength(0);
    expect(s.activeTimer).toBeNull();
    expect(s.gamification.total_xp).toBe(0);
    expect(s.gamificationEvents).toHaveLength(0);

    expect(await repo.getWorkoutSessions()).toHaveLength(0);
    expect(await repo.getAllSetLogs()).toHaveLength(0);
    expect(await repo.getActiveTimer()).toBeNull();

    // Backup export remains 100% valid
    const exported = JSON.parse(await exportBackupJson(repo, 'complete', '2027-01-04'));
    expect(() => validateBackupRelationships(exported.data)).not.toThrow();
  });

  it('starts official workout and opens runner when user clicks "Iniciar treino" inside the unstarted-workout prompt', async () => {
    const { repo } = await seedStoreForToday('2027-01-04');
    render(<WorkoutTab />);

    const cardStartButtons = screen.getAllByRole('button', { name: /^Iniciar$/i });
    fireEvent.click(cardStartButtons[0]);

    const dialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /^Iniciar treino$/i }));
    });

    expect(useBayGymStore.getState().activeWorkoutSession?.status).toBe('in_progress');
    expect(await repo.getWorkoutSessions()).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Voltar para lista de exercícios/i })).toBeInTheDocument();
    expect(screen.queryByText(/Modo avulso/i)).not.toBeInTheDocument();
  });

  it('blocks Concluir Direto silently starting a session and prompts user to start workout first', async () => {
    const { repo } = await seedStoreForToday('2027-01-04');
    render(<WorkoutTab />);

    const directButtons = screen.getAllByRole('button', { name: /Concluir Direto/i });
    fireEvent.click(directButtons[0]);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/inicie o treino/i);
    expect(useBayGymStore.getState().activeWorkoutSession).toBeNull();
    expect(await repo.getWorkoutSessions()).toHaveLength(0);
  });

  it('auto-resumes a paused workout when the user starts a set inside ActiveExerciseRunner', async () => {
    await seedStoreForToday('2027-01-04');
    await useBayGymStore.getState().startWorkoutSession('seg_upper_a');
    await useBayGymStore.getState().toggleWorkoutPause();
    const exec = useBayGymStore.getState().exerciseExecutions[0];
    useBayGymStore.getState().openExerciseRunner(exec.id);

    render(<WorkoutTab />);
    expect(useBayGymStore.getState().activeWorkoutSession?.paused_at).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Iniciar série$/i }));
    });

    expect(useBayGymStore.getState().activeWorkoutSession?.paused_at).toBeNull();
    expect(useBayGymStore.getState().activeTimer?.kind).toBe('workout_set');
    expect(useBayGymStore.getState().activeTimer?.paused_at).toBeNull();
  });

  it('closes ephemeral practice runner via Android hardware back action instead of exiting the app', async () => {
    const { handleAppBackAction } = await import('@/components/dialogFocus');
    await seedStoreForToday('2027-01-04');
    render(<WorkoutTab />);

    fireEvent.click(screen.getAllByRole('button', { name: /^Iniciar$/i })[0]);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Iniciar série sem registrar o treino/i }));

    expect(useBayGymStore.getState().ephemeralPracticeExerciseId).toBeTruthy();

    const handled = handleAppBackAction({
      settingsOpen: false,
      reviewOpen: false,
      menuOpen: false,
      baymaxExpanded: false,
      activeExerciseExecutionId: useBayGymStore.getState().activeExerciseExecutionId,
      ephemeralPracticeExerciseId: useBayGymStore.getState().ephemeralPracticeExerciseId,
      activeTab: 'treino',
      baseTab: 'treino',
      setSettingsOpen: () => {},
      setReviewOpen: () => {},
      setMenuOpen: () => {},
      setBaymaxExpanded: () => {},
      closeExerciseRunner: () => useBayGymStore.getState().openExerciseRunner(null),
      closeEphemeralRunner: () => useBayGymStore.getState().setEphemeralPracticeExerciseId(null),
      setActiveTab: () => {},
    });

    expect(handled).toBe(true);
    expect(useBayGymStore.getState().ephemeralPracticeExerciseId).toBeNull();
  });
});

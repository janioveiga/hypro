import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';

// Mock WebGL canvas for Baymax3DCompanion / Exercise3DViewer in jsdom cleanly
vi.mock('@/components/avatar/Baymax3DCompanion', () => ({
  Baymax3DCompanion: ({ level, mood }: { level: number; mood: string }) => (
    <div data-testid="baymax-3d-mock">
      Baymax 3D Nv {level} ({mood})
    </div>
  ),
}));

function resetStoreWithFreshRepo(): WebHyproRepository {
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

async function launchDemoAndEnsureSession(): Promise<void> {
  const demoBtn = await screen.findByRole('button', {
    name: /Explorar o treino de exemplo/i,
  });
  fireEvent.click(demoBtn);

  // Lands on GymBay WorkoutTab with weekly progress
  await screen.findByText('Foco da semana');

  // If today is a rest day (Sat/Sun), click the first training session pill (e.g. Push A)
  const startButtons = screen.queryAllByRole('button', { name: /^Iniciar$/i });
  if (startButtons.length === 0) {
    fireEvent.click(screen.getByText('Escolher treino'));
    const pushSessionBtn = screen.getByRole('button', { name: /Push/i });
    fireEvent.click(pushSessionBtn);
    await screen.findAllByRole('button', { name: /^Iniciar$/i });
  }
}

describe('GymBay UI Integration Flows', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.localStorage.clear();
    resetStoreWithFreshRepo();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    setBayGymRepositoryForTesting(null);
    consoleErrorSpy.mockRestore();
  });

  it('launches demo from onboarding and lands on WorkoutTab with weekly progress & exercises', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    expect(screen.getByText('GymBay')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Iniciar$/i }).length).toBeGreaterThan(0);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('runs Active Set flow: Start Set -> Finish Set -> Rest Timer starts immediately -> live Proximity Meter -> Save Set', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    // Start official workout first
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar treino$/i }));
    await screen.findByRole('region', { name: /Cronômetro do treino/i });

    // Open runner on first exercise
    const startButtons = screen.getAllByRole('button', { name: /^Iniciar$/i });
    fireEvent.click(startButtons[0]);

    // Select first working set ("Série 1") so live Protocol Proximity Meter & RIR are active
    const workingSetSlot = await screen.findByRole('button', { name: /Série 1/i });
    fireEvent.click(workingSetSlot);

    // Stage 1 -> Stage 2: Start Set
    const startSetBtn = screen.getByRole('button', { name: /Iniciar Série/i });
    fireEvent.click(startSetBtn);

    await screen.findByText(/Série em andamento/i);

    // Stage 2 -> Stage 3: Finish Set (Rest Timer starts IMMEDIATELY while form is open!)
    const finishSetBtn = screen.getByRole('button', {
      name: /Finalizar série e iniciar descanso/i,
    });
    fireEvent.click(finishSetBtn);

    // Verify Rest Timer is actively running while 1-hand form is open
    await screen.findByText(/Descanso em andamento/i);
    expect(useBayGymStore.getState().activeTimer?.kind).toBe('workout_rest');

    // Fill load, reps, RIR, ROM
    const loadInput = screen.getByLabelText(/Carga em quilogramas/i);
    fireEvent.change(loadInput, { target: { value: '60' } });

    const repsInput = screen.getByLabelText(/Repetições Feitas/i);
    fireEvent.change(repsInput, { target: { value: '10' } });

    const romFullBtn = screen.getByRole('button', { name: /^Completa$/i });
    fireEvent.click(romFullBtn);

    // Live Protocol Proximity Meter MUST be visible
    expect(screen.getByText(/Proximidade da meta/i)).toBeInTheDocument();

    // Save Set
    const saveBtn = screen.getByRole('button', { name: /Salvar Série 1/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const sets = useBayGymStore.getState().setLogs;
      expect(sets.length).toBe(1);
      expect(sets[0].carga_kg).toBe(60);
      expect(sets[0].reps_feitas).toBe(10);
      expect(sets[0].amplitude_rom).toBe('completa');
    });

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('awards minimal XP (+10 XP, no precision bonus) for Concluir Direto', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    fireEvent.click(screen.getByRole('button', { name: /^Iniciar treino$/i }));
    await screen.findByRole('region', { name: /Cronômetro do treino/i });

    const xpBefore = useBayGymStore.getState().gamification.total_xp;
    fireEvent.click(screen.getAllByText('Técnica e opções')[0]);
    const directBtns = screen.getAllByRole('button', { name: /Concluir Direto/i });
    fireEvent.click(directBtns[0]);

    await screen.findByText(/Concluído sem verificar as séries/i);

    const state = useBayGymStore.getState();
    expect(state.gamification.total_xp).toBe(xpBefore + 10);
    expect(state.gamificationEvents[0]?.precision_bonus).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('opens Trocar só hoje substitution dialog and swaps exercise for today', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    fireEvent.click(screen.getByRole('button', { name: /^Iniciar treino$/i }));
    await screen.findByRole('region', { name: /Cronômetro do treino/i });

    fireEvent.click(screen.getAllByText('Técnica e opções')[0]);
    const swapBtns = screen.getAllByRole('button', { name: /Trocar só hoje/i });
    fireEvent.click(swapBtns[0]);

    const dialogTitle = await screen.findByText(/Trocar só hoje \(/i);
    const dialogEl = dialogTitle.closest('dialog') as HTMLDialogElement;
    expect(dialogEl).toBeTruthy();

    // Pick a non-original alternative from the substitution list
    const optionButtons = within(dialogEl)
      .getAllByRole('button')
      .filter((btn) => !btn.getAttribute('aria-label')?.includes('Fechar') && !btn.textContent?.includes('(Original)'));

    expect(optionButtons.length).toBeGreaterThan(0);
    fireEvent.click(optionButtons[0]);

    await screen.findByText(/Trocado hoje \(original:/i);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('allows manual Desativar toggle without hard-locking and re-enabling in SelfAssessmentTab', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    // Manually disable first exercise
    fireEvent.click(screen.getAllByText('Técnica e opções')[0]);
    const disableBtns = screen.getAllByRole('button', { name: /^Desativar$/i });
    fireEvent.click(disableBtns[0]);

    await screen.findByText(/Desativado manualmente/i);
    expect(useBayGymStore.getState().disabledExercises.length).toBe(1);

    // App is NOT hard-locked — other exercises still have enabled Iniciar button
    const enabledStartBtns = screen
      .getAllByRole('button', { name: /^Iniciar$/i })
      .filter((b) => !(b as HTMLButtonElement).disabled);
    expect(enabledStartBtns.length).toBeGreaterThan(0);

    // Switch to Check-in / SelfAssessmentTab and re-enable the disabled exercise
    fireEvent.click(screen.getByRole('button', { name: 'Rotina' }));
    fireEvent.click(screen.getByRole('button', { name: /^Autoavaliação$/i }));
    await screen.findByRole('heading', { name: /Exercícios Desativados/i });

    const reactivateBtn = screen.getByRole('button', { name: /^Reativar$/i });
    fireEvent.click(reactivateBtn);

    await waitFor(() => {
      expect(useBayGymStore.getState().disabledExercises.length).toBe(0);
    });
    expect(screen.getByText(/Nenhum exercício desativado no momento/i)).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('switches across all 7 tabs and verifies Hydration quick-add, Sleep save, and SelfAssessment missing-data indicators', async () => {
    render(<App />);
    await launchDemoAndEnsureSession();

    // 1. Cardio Tab
    fireEvent.click(screen.getByRole('button', { name: /^Cardio$/i }));
    await screen.findByRole('heading', {name:'Meta semanal de cardio'});
    expect(screen.getByRole('button', { name: /Adicionar cardio/i })).toBeInTheDocument();

    // 2. Macros Tab
    fireEvent.click(screen.getByRole('button', { name: 'Rotina' }));
    fireEvent.click(screen.getByRole('button', { name: /^Alimentação$/i }));
    await screen.findByText(/Alimentação de hoje/i);
    expect(screen.getByRole('button', { name: /^Foto$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Descrição$/i })).toBeInTheDocument();

    // 3. Hydration Tab + Quick-add
    fireEvent.click(screen.getByRole('button', { name: 'Rotina' }));
    fireEvent.click(screen.getByRole('button', { name: /^Água$/i }));
    await screen.findByText(/Água de hoje/i);
    fireEvent.click(screen.getByRole('button', { name: /\+300 mililitros/i }));
    await waitFor(() => {
      const totalMl = useBayGymStore
        .getState()
        .todayHydrationLogs.reduce((acc, h) => acc + h.agua_ml, 0);
      expect(totalMl).toBe(300);
    });
    expect(screen.getByText('300 mililitros')).toBeInTheDocument();

    // 4. Sleep Tab + Save
    fireEvent.click(screen.getByRole('button', { name: 'Rotina' }));
    fireEvent.click(screen.getByRole('button', { name: /^Sono$/i }));
    await screen.findByText(/Sono de hoje/i);
    fireEvent.click(screen.getByRole('button', { name: /Salvar sono/i }));
    await waitFor(() => {
      expect(useBayGymStore.getState().todaySleepLog).not.toBeNull();
    });

    // 5. Self-Assessment Tab + Missing Data Indicators
    fireEvent.click(screen.getByRole('button', { name: 'Rotina' }));
    fireEvent.click(screen.getByRole('button', { name: /^Autoavaliação$/i }));
    await screen.findByText(/Autoavaliação de hoje/i);
    expect(screen.getByText(/Histórico diário/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Não preenchido/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Métricas' }));
    await screen.findByRole('heading', { name: 'Métricas' });
    expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');

    // Open Season Recap & Settings Drawer modals cleanly
    fireEvent.click(screen.getByRole('button', { name: /revisão científica/i }));
    await screen.findByText(/Revisão do seu plano/i);
    fireEvent.click(screen.getByRole('button', { name: /Fechar revisão científica/i }));

    fireEvent.click(screen.getByRole('button', { name: /Configurações do GymBay/i }));
    await screen.findByText(/Configurações GymBay/i);
    expect(screen.getByText(/Cópia de segurança/i)).toBeInTheDocument();

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

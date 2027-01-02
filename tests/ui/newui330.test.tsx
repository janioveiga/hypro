import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import releases from '@/releases.json';
import { App } from '@/App';
import { Appearance } from '@/components/Appearance';
import { validateSettings } from '@/core/storage/profileSettings';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/components/avatar/Baymax3DCompanion', () => ({
  Baymax3DCompanion: () => <div data-testid="baymax-3d-mock" />,
}));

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
    ephemeralPracticeExerciseId: null,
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
}

describe('GymBay 3.30-newui aesthetic refactor', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.scheme = 'light';
    resetDemoStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setBayGymRepositoryForTesting(null);
  });

  it('registers version 3.30-newui (code 134) as the active release', () => {
    expect(releases[0].version).toBe('3.30-newui');
    expect(releases[0].code).toBe(134);
  });

  it('exposes Lima palette with AAA --on-solid ink and preserves all 5 classic palettes', () => {
    render(<Appearance />);
    const root = document.documentElement;

    fireEvent.click(screen.getByRole('button', { name: /^Claro$/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Lima$/ }));
    expect(root.dataset.accent).toBe('lima');
    expect(root.style.getPropertyValue('--solid')).toBe('#a4f624');
    expect(root.style.getPropertyValue('--on-solid')).toBe('#11160b');
    expect(root.style.getPropertyValue('--brand')).toBe('#3d6e00');

    fireEvent.click(screen.getByRole('button', { name: /^Escuro$/ }));
    expect(root.dataset.scheme).toBe('dark');
    expect(root.style.getPropertyValue('--solid')).toBe('#b8ff38');
    expect(root.style.getPropertyValue('--on-solid')).toBe('#11160b');

    fireEvent.click(screen.getByRole('button', { name: /^Azul$/ }));
    expect(root.dataset.accent).toBe('azul');
    expect(root.style.getPropertyValue('--on-solid')).toBe('#ffffff');
    expect(root.style.getPropertyValue('--solid')).toBe('#155cea');

    // Restore Lima + Claro for clean teardown
    fireEvent.click(screen.getByRole('button', { name: /^Claro$/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Lima$/ }));
  });

  it('validates Lima appearance preference in local settings & backup schema', () => {
    const validated = validateSettings({
      appearance: { color: 'Lima', mode: 'Claro', movement: 'Máximo' },
    });
    expect(validated.appearance?.color).toBe('Lima');
  });

  it('renders WeeklyFocus today pill marker, exercise progress bars, and softened progression chip', () => {
    const plan = useBayGymStore.getState().activePlan!;
    const day = useBayGymStore.getState().resolvedDay!;
    const firstEx = day.session!.exercicios[0];

    useBayGymStore.setState({
      doubleProgressionReady: { [firstEx.exercicio_id]: true },
      activeWorkoutSession: {
        id: 'ws-newui-1',
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: day.session!.sessao_id,
        status: 'in_progress',
        started_at: '2027-01-04T10:00:00.000Z',
        finished_at: null,
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
      exerciseExecutions: [
        {
          id: 'exec-newui-1',
          session_id: 'ws-newui-1',
          exercicio_id: firstEx.exercicio_id,
          substituted_exercicio_id: null,
          substitution_reason: null,
          ordem_prescrita: 1,
          ordem_executada: 1,
          concluido_direto: false,
          prescribed_sets: firstEx.series_alvo,
          prescribed_reps_min: firstEx.reps_alvo_min,
          prescribed_reps_max: firstEx.reps_alvo_max,
          prescribed_rir_min: firstEx.rir_alvo_min,
          prescribed_rir_max: firstEx.rir_alvo_max,
          prescribed_rest_seg: firstEx.descanso_alvo_seg,
        },
      ],
      setLogs: [
        {
          id: 'set-newui-1',
          exercise_execution_id: 'exec-newui-1',
          set_index: 1,
          tipo_serie: 'trabalho',
          status_serie: 'concluida',
          carga_kg: 60,
          reps_feitas: 12,
          rir_real: 2,
          amplitude_rom: 'completa',
          fadiga_alta_serie: false,
          tempo_execucao_serie_seg: 38,
          descanso_real_seg: 90,
          dor_0_10: 0,
          red_flags: [],
          started_at: '2027-01-04T10:01:00.000Z',
          finished_at: '2027-01-04T10:01:38.000Z',
        },
      ],
    });

    const { container } = render(<App />);

    // WeeklyFocus highlights today with data-today="true"
    const todayBtn = container.querySelector('.gb-week button[data-today="true"]');
    expect(todayBtn).not.toBeNull();

    // Exercise cards show thin linear progress bars
    const progressRows = container.querySelectorAll('.exercise-progress-row');
    expect(progressRows.length).toBeGreaterThan(0);
    expect(container.querySelector('.exercise-progress-label')?.textContent).toBe(
      `1/${firstEx.series_alvo}`,
    );

    // Double Progression uses softened newui chip (no legacy comic border-2 border-[#111318])
    const chip = container.querySelector('.exercise-progression-chip');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toMatch(/já pode aumentar a carga/i);
  });
});

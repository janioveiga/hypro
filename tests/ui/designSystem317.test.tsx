import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '@/App';
import { Appearance } from '@/components/Appearance';
import { motionLevel } from '@/components/movement';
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

describe('GymBay 3.17 design system (A1–A6)', () => {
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

  it('A5: renders clean header buttons with 48px semantic labels and non-color due indicator', () => {
    useBayGymStore.setState({ reviewDue: true });
    render(<App />);

    const libBtn = screen.getByRole('button', { name: /Biblioteca de exercícios/i });
    const revBtn = screen.getByRole('button', { name: /Abrir revisão científica \(revisão pendente\)/i });
    const cfgBtn = screen.getByRole('button', { name: /Configurações do GymBay/i });

    expect(revBtn).toHaveClass('due');
    expect(revBtn).toHaveAttribute('data-due', 'true');
    expect(libBtn).toBeInTheDocument();
    expect(cfgBtn).toBeInTheDocument();

    fireEvent.click(libBtn);
    expect(libBtn).toHaveAttribute('aria-current', 'page');
  });

  it('applies all 5 accent palettes across Claro, Escuro and Sistema and keeps all 3 motion levels', () => {
    render(<Appearance />);
    const colors = ['Azul', 'Verde', 'Roxo', 'Laranja', 'Vermelho'];
    for (const color of colors) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${color}$`) }));
      expect(document.documentElement.style.getPropertyValue('--brand')).not.toBe('');
      expect(document.documentElement.style.getPropertyValue('--solid')).not.toBe('');
    }

    fireEvent.click(screen.getByRole('button', { name: /^Escuro$/ }));
    expect(document.documentElement.dataset.scheme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: /^Claro$/ }));
    expect(document.documentElement.dataset.scheme).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: /^Sistema$/ }));
    expect(['light', 'dark']).toContain(document.documentElement.dataset.scheme);

    fireEvent.click(screen.getByRole('button', { name: /^Leve$/ }));
    expect(motionLevel()).toBe('Mínimo');
    fireEvent.click(screen.getByRole('button', { name: /^Médio$/ }));
    expect(motionLevel()).toBe('Máximo');
    fireEvent.click(screen.getByRole('button', { name: /^Máximo$/ }));
    expect(motionLevel()).toBe('Ultra');
  });

  it('A6: exposes non-color completed state on finished workout session hero', () => {
    const plan = useBayGymStore.getState().activePlan!;
    const day = useBayGymStore.getState().resolvedDay!;
    const sess = day.session!;
    useBayGymStore.setState({
      activeWorkoutSession: {
        id: 'ws-done-317',
        date: '2027-01-04',
        plan_version: plan.versao,
        sessao_id: sess.sessao_id,
        status: 'completed',
        started_at: '2027-01-04T10:00:00.000Z',
        finished_at: '2027-01-04T10:45:00.000Z',
        tempo_total_treino_min: 45,
        override_type_applied: null,
      },
    });
    const { container } = render(<App />);
    const hero = container.querySelector('.session');
    expect(hero).toHaveAttribute('data-finished', 'true');
    expect(screen.getByText(/Treino concluído/i)).toBeInTheDocument();
  });
});

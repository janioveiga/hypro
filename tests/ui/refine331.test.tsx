import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import releases from '@/releases.json';
import { createValidSamplePlan } from '../fixtures/samplePlan';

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

describe('GymBay 3.31 front-end refinement', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setBayGymRepositoryForTesting(null);
  });

  it('registers version 3.31 (code 135) at the top of releases.json', () => {
    expect(releases[0].version).toBe('3.31');
    expect(releases[0].code).toBe(135);
  });

  it('closes Trocar treino dropdown on outside click and Escape (restoring focus) and switches session cleanly', () => {
    const { container } = render(<WorkoutTab />);
    const details = container.querySelector('details.plans') as HTMLDetailsElement;
    const summary = details.querySelector('summary') as HTMLElement;
    expect(details).toBeTruthy();
    expect(summary).toHaveTextContent(/Trocar treino|Escolher treino/i);

    // Open dropdown
    details.open = true;
    expect(details.open).toBe(true);

    // Escape closes dropdown and restores focus to summary
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);

    // Open again and click outside (.gb-focus) -> closes dropdown without conflict
    details.open = true;
    const focusCard = container.querySelector('.gb-focus') as HTMLElement;
    expect(focusCard).toBeTruthy();
    fireEvent.pointerDown(focusCard);
    expect(details.open).toBe(false);

    // Open and select another session
    details.open = true;
    const buttons = details.querySelectorAll('div[role="group"] button');
    expect(buttons.length).toBeGreaterThan(1);
    fireEvent.click(buttons[1]);
    expect(details.open).toBe(false);
    expect(useBayGymStore.getState().selectedSessionId).toBeTruthy();
  });

  it('marks today explicitly in WeeklyFocus bar with data-today', () => {
    const { container } = render(<WorkoutTab />);
    const todayBtn = container.querySelector('.gb-week button[data-today="true"]');
    expect(todayBtn).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Foco da semana' })).toBeInTheDocument();
  });
});

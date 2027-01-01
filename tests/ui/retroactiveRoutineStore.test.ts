import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

let initialState: ReturnType<typeof useBayGymStore.getState>;
let repo: WebHyproRepository;

beforeEach(async () => {
  initialState = useBayGymStore.getState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-12T12:00:00.000Z'));
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: true,
    todayIso: '2027-01-12',
    activeTab: 'treino',
    activeWorkoutSession: null,
    activeExerciseExecutionId: null,
    activeTimer: null,
    workoutSessions: [],
    exerciseExecutions: [],
    setLogs: [],
    todayHydrationLogs: [],
    allHydrationLogs: [],
    todayMeals: [],
    yesterdayMeals: [],
    allMealLogs: [],
    todaySleepLog: null,
    recentSleepLogs: [],
    todayCheckin: null,
    recentCheckins: [],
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
  await useBayGymStore.getState().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
  useBayGymStore.setState({ todayIso: '2027-01-12' });
});

afterEach(() => {
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('GymBay 3.24 — Retroactive date logging in store (water, meals, sleep, self-assessment)', () => {
  it('logs hydration on a past date without polluting todayHydrationLogs and clamps future dates to today', async () => {
    const store = useBayGymStore.getState();
    await store.addHydration(500, 'copos', '2027-01-10');
    await store.addHydration(300, 'copos', '2027-01-15'); // future date must clamp to todayIso

    const s = useBayGymStore.getState();
    expect(s.allHydrationLogs).toHaveLength(2);
    expect(s.allHydrationLogs.find((h) => h.agua_ml === 500)?.date).toBe('2027-01-10');
    expect(s.allHydrationLogs.find((h) => h.agua_ml === 300)?.date).toBe('2027-01-12');
    expect(s.todayHydrationLogs).toHaveLength(1);
    expect(s.todayHydrationLogs[0].agua_ml).toBe(300);

    // Persisted in repository
    const persisted = await repo.getHydrationLogs();
    expect(persisted).toHaveLength(2);
    expect(persisted.some((h) => h.date === '2027-01-10' && h.agua_ml === 500)).toBe(true);
  });

  it('logs, copies and deletes meals on past dates while keeping todayMeals and yesterdayMeals in sync', async () => {
    const store = useBayGymStore.getState();
    // Meal two days ago (2027-01-10)
    await store.addMealLog({
      date: '2027-01-10',
      nome_refeicao: 'Almoço retrasado',
      carboidrato_g: 80,
      fibras_g: 10,
      proteina_g: 45,
      gordura_g: 15,
      calorias_kcal: 635,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [],
    });

    // Copy previous day (2027-01-10) into yesterday (2027-01-11)
    const copiedCount = await useBayGymStore.getState().copyYesterdayMeals('2027-01-11');
    expect(copiedCount).toBe(1);

    const s1 = useBayGymStore.getState();
    expect(s1.todayMeals).toHaveLength(0);
    expect(s1.yesterdayMeals).toHaveLength(1);
    expect(s1.yesterdayMeals[0].date).toBe('2027-01-11');
    expect(s1.allMealLogs).toHaveLength(2);

    // Delete yesterday's copied meal -> yesterdayMeals updates too
    await useBayGymStore.getState().deleteMealLog(s1.yesterdayMeals[0].id);
    expect(useBayGymStore.getState().yesterdayMeals).toHaveLength(0);
    expect(useBayGymStore.getState().allMealLogs).toHaveLength(1);
  });

  it('saves sleep and daily check-in on past dates without overwriting todaySleepLog or todayCheckin', async () => {
    const store = useBayGymStore.getState();
    await store.saveSleepLog(8, 5, 'Sono ótimo hoje');
    await store.saveDailyCheckin({ fadiga_1_5: 2, creatina_tomada: true, peso_jejum_kg: 76.5 });

    // Now backfill a past day (2027-01-10)
    await useBayGymStore.getState().saveSleepLog(5.5, 2, 'Dormi tarde', '2027-01-10');
    await useBayGymStore
      .getState()
      .saveDailyCheckin({ fadiga_1_5: 4, creatina_tomada: false, peso_jejum_kg: 77.1 }, '2027-01-10');

    const s = useBayGymStore.getState();
    // Today remains untouched
    expect(s.todaySleepLog?.date).toBe('2027-01-12');
    expect(s.todaySleepLog?.horas_sono).toBe(8);
    expect(s.todayCheckin?.date).toBe('2027-01-12');
    expect(s.todayCheckin?.fadiga_1_5).toBe(2);
    expect(s.todayCheckin?.peso_jejum_kg).toBe(76.5);

    // Past day persisted cleanly in recentSleepLogs & recentCheckins
    const pastSleep = s.recentSleepLogs.find((row) => row.date === '2027-01-10');
    expect(pastSleep?.id).toBe('sleep_2027-01-10');
    expect(pastSleep?.horas_sono).toBe(5.5);
    expect(pastSleep?.qualidade_sono).toBe(2);

    const pastCheckin = s.recentCheckins.find((row) => row.date === '2027-01-10');
    expect(pastCheckin?.id).toBe('checkin_2027-01-10');
    expect(pastCheckin?.fadiga_1_5).toBe(4);
    expect(pastCheckin?.peso_jejum_kg).toBe(77.1);
  });

  it('preserves active today streak and last_active_date when logging retroactive XP', async () => {
    // Active today (streak 3)
    useBayGymStore.setState((s) => ({
      gamification: {
        ...s.gamification,
        total_xp: 100,
        current_streak_days: 3,
        longest_streak_days: 3,
        last_active_date: '2027-01-12',
      },
    }));

    await useBayGymStore.getState().addHydration(400, 'copos', '2027-01-09');

    const s = useBayGymStore.getState();
    expect(s.gamification.total_xp).toBeGreaterThan(100);
    expect(s.gamification.last_active_date).toBe('2027-01-12');
    expect(s.gamification.current_streak_days).toBe(3);
    expect(s.gamificationEvents[0]?.date).toBe('2027-01-09');
  });
});

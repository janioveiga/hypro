import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import type { SetLog } from '@/core/types/logs';

let initialState: ReturnType<typeof useBayGymStore.getState>;
let repo: WebHyproRepository;

beforeEach(async () => {
  initialState = useBayGymStore.getState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-11T10:00:00.000Z'));
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: true,
    todayIso: '2027-01-11',
    activeTab: 'treino',
    activeWorkoutSession: null,
    activeExerciseExecutionId: null,
    activeTimer: null,
    workoutSessions: [],
    exerciseExecutions: [],
    setLogs: [],
    allHydrationLogs: [],
    todayHydrationLogs: [],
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
  useBayGymStore.setState({ todayIso: '2027-01-11' });
});

afterEach(() => {
  vi.useRealTimers();
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
});

describe('GymBay 3.23 Task 3 — Store workout lifecycle (start, pause/resume, finish with pause, abandon + XP/clinical rollback)', () => {
  it('starts session without opening exercise runner, pauses/resumes syncing workout timer, and discounts pause on finish', async () => {
    const started = await useBayGymStore.getState().startWorkoutSession('seg_upper_a');
    expect(started).not.toBeNull();
    expect(started!.status).toBe('in_progress');
    expect(started!.paused_at).toBeNull();
    expect(started!.accumulated_paused_ms).toBe(0);
    expect(useBayGymStore.getState().activeExerciseExecutionId).toBeNull();

    const exec = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === started!.id)!;
    await useBayGymStore.getState().startSetTimer(exec.id, 1, 60);

    // Advance 10 min, pause workout -> both session and active set timer pause
    vi.setSystemTime(new Date('2027-01-11T10:10:00.000Z'));
    const paused = await useBayGymStore.getState().toggleWorkoutPause();
    expect(paused?.paused_at).toBe('2027-01-11T10:10:00.000Z');
    expect(useBayGymStore.getState().activeTimer?.paused_at).toBe('2027-01-11T10:10:00.000Z');

    // Advance 20 min paused, resume -> accumulated_paused_ms = 20 min
    vi.setSystemTime(new Date('2027-01-11T10:30:00.000Z'));
    const resumed = await useBayGymStore.getState().toggleWorkoutPause();
    expect(resumed?.paused_at).toBeNull();
    expect(resumed?.accumulated_paused_ms).toBe(20 * 60_000);
    expect(useBayGymStore.getState().activeTimer?.paused_at).toBeNull();
    expect(useBayGymStore.getState().activeTimer?.accumulated_paused_ms).toBe(20 * 60_000);

    // Advance 5 min active, pause again, then finish while paused (total active = 15 min)
    vi.setSystemTime(new Date('2027-01-11T10:35:00.000Z'));
    await useBayGymStore.getState().toggleWorkoutPause();
    vi.setSystemTime(new Date('2027-01-11T11:05:00.000Z'));
    await useBayGymStore.getState().finishWorkoutSession();

    const finished = useBayGymStore.getState().activeWorkoutSession!;
    expect(finished.status).toBe('completed');
    expect(finished.paused_at).toBeNull();
    expect(finished.tempo_total_treino_min).toBe(15);
  });

  it('abandons session discarding all session data, reverting session XP/clinical flags, and preserving other daily habits', async () => {
    // Log hydration BEFORE workout so today already has a non-workout XP event
    await useBayGymStore.getState().addHydration(500, 'copos');
    const xpAfterWater = useBayGymStore.getState().gamification.total_xp;
    expect(xpAfterWater).toBeGreaterThan(0);

    const session = (await useBayGymStore.getState().startWorkoutSession('seg_upper_a'))!;
    const exec = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === session.id)!;
    await useBayGymStore.getState().startSetTimer(exec.id, 1, 60);

    const setLog: SetLog = {
      id: 'set-abandon-1',
      exercise_execution_id: exec.id,
      set_index: 1,
      tipo_serie: 'trabalho',
      status_serie: 'concluida',
      carga_kg: 50,
      reps_feitas: 10,
      rir_real: 2,
      tempo_execucao_serie_seg: 35,
      descanso_real_seg: 90,
      amplitude_rom: 'completa',
      fadiga_alta_serie: false,
      dor_0_10: 6, // triggers immediate alerta_vermelho clinical_flag
      red_flags: [],
      started_at: '2027-01-11T10:02:00.000Z',
      finished_at: '2027-01-11T10:02:35.000Z',
    };
    await useBayGymStore.getState().logSet(setLog, { rirMin: 1, rirMax: 2, restSeg: 90 });

    expect(useBayGymStore.getState().gamification.total_xp).toBeGreaterThan(xpAfterWater);
    expect((await repo.getClinicalFlags()).some((f) => f.exercicio_id === exec.exercicio_id)).toBe(true);

    await useBayGymStore.getState().abandonWorkoutSession();

    const s = useBayGymStore.getState();
    expect(s.activeWorkoutSession).toBeNull();
    expect(s.activeExerciseExecutionId).toBeNull();
    expect(s.activeTimer).toBeNull();
    expect(s.workoutSessions.find((ws) => ws.id === session.id)).toBeUndefined();
    expect(s.exerciseExecutions.filter((e) => e.session_id === session.id)).toHaveLength(0);
    expect(s.setLogs.find((row) => row.id === 'set-abandon-1')).toBeUndefined();
    // Exact XP rollback preserving water XP and streak
    expect(s.gamification.total_xp).toBe(xpAfterWater);
    expect(s.gamification.last_active_date).toBe('2027-01-11');
    expect(s.gamification.current_streak_days).toBe(1);
    // Clinical flag created only by discarded session was cleaned up
    expect((await repo.getClinicalFlags()).some((f) => f.exercicio_id === exec.exercicio_id)).toBe(false);
    // Persisted repo matches memory
    expect(await repo.getWorkoutSessions()).toHaveLength(0);
    expect(await repo.getAllSetLogs()).toHaveLength(0);
  });

  it('restores last_active_date and current_streak_days when abandoned workout was the only activity today', async () => {
    const session = (await useBayGymStore.getState().startWorkoutSession('seg_upper_a'))!;
    const exec = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === session.id)!;
    await useBayGymStore.getState().completeExerciseDirect(exec.id);

    expect(useBayGymStore.getState().gamification.total_xp).toBe(10);
    expect(useBayGymStore.getState().gamification.last_active_date).toBe('2027-01-11');
    expect(useBayGymStore.getState().gamification.current_streak_days).toBe(1);

    await useBayGymStore.getState().abandonWorkoutSession();

    const gam = useBayGymStore.getState().gamification;
    expect(gam.total_xp).toBe(0);
    expect(gam.level).toBe(1);
    expect(gam.last_active_date).toBeNull();
    expect(gam.current_streak_days).toBe(0);
    expect(gam.longest_streak_days).toBe(0);
  });

  it('downgrades clinical_flag from alerta_vermelho back to alerta_amarelo when prior sessions only triggered yellow', async () => {
    // Seed two prior sessions with yellow pain (dor 4/10) so painGate produces 'amarelo'
    const s1 = (await useBayGymStore.getState().startWorkoutSession('seg_upper_a'))!;
    const e1 = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === s1.id)!;
    const baseSet = {
      set_index: 1,
      tipo_serie: 'trabalho' as const,
      status_serie: 'concluida' as const,
      carga_kg: 50,
      reps_feitas: 10,
      rir_real: 2,
      tempo_execucao_serie_seg: 30,
      descanso_real_seg: 90,
      amplitude_rom: 'completa' as const,
      fadiga_alta_serie: false,
      red_flags: [] as [],
    };
    await useBayGymStore.getState().logSet(
      {
        ...baseSet,
        id: 'set-prev-yellow-1',
        exercise_execution_id: e1.id,
        dor_0_10: 4,
        started_at: '2027-01-11T09:00:00.000Z',
        finished_at: '2027-01-11T09:00:30.000Z',
      },
      { rirMin: 1, rirMax: 2, restSeg: 90 }
    );
    await useBayGymStore.getState().finishWorkoutSession();

    // Advance to next day: second yellow session triggers persisted alerta_amarelo
    vi.setSystemTime(new Date('2027-01-12T10:00:00.000Z'));
    useBayGymStore.setState({ todayIso: '2027-01-12', activeWorkoutSession: null });
    const s2 = (await useBayGymStore.getState().startWorkoutSession('seg_upper_a'))!;
    const e2 = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === s2.id)!;
    await useBayGymStore.getState().logSet(
      {
        ...baseSet,
        id: 'set-prev-yellow-2',
        exercise_execution_id: e2.id,
        dor_0_10: 4,
        started_at: '2027-01-12T10:01:00.000Z',
        finished_at: '2027-01-12T10:01:30.000Z',
      },
      { rirMin: 1, rirMax: 2, restSeg: 90 }
    );
    await useBayGymStore.getState().finishWorkoutSession();
    expect((await repo.getClinicalFlags()).find((f) => f.exercicio_id === e2.exercicio_id)?.status).toBe(
      'alerta_amarelo'
    );

    // Day 3: log pain 6/10 -> escalates flag to alerta_vermelho, then abandon session
    vi.setSystemTime(new Date('2027-01-13T10:00:00.000Z'));
    useBayGymStore.setState({ todayIso: '2027-01-13', activeWorkoutSession: null });
    const s3 = (await useBayGymStore.getState().startWorkoutSession('seg_upper_a'))!;
    const e3 = useBayGymStore.getState().exerciseExecutions.find((e) => e.session_id === s3.id)!;
    await useBayGymStore.getState().logSet(
      {
        ...baseSet,
        id: 'set-red-discarded',
        exercise_execution_id: e3.id,
        dor_0_10: 6,
        started_at: '2027-01-13T10:01:00.000Z',
        finished_at: '2027-01-13T10:01:30.000Z',
      },
      { rirMin: 1, rirMax: 2, restSeg: 90 }
    );
    expect((await repo.getClinicalFlags()).find((f) => f.exercicio_id === e3.exercicio_id)?.status).toBe(
      'alerta_vermelho'
    );

    await useBayGymStore.getState().abandonWorkoutSession();
    expect((await repo.getClinicalFlags()).find((f) => f.exercicio_id === e3.exercicio_id)?.status).toBe(
      'alerta_amarelo'
    );
  });

  it('guards finishWorkoutSession against concurrent double calls so finish XP is never awarded twice', async () => {
    await useBayGymStore.getState().startWorkoutSession('seg_upper_a');
    await Promise.all([
      useBayGymStore.getState().finishWorkoutSession(),
      useBayGymStore.getState().finishWorkoutSession(),
    ]);
    const finishEvents = useBayGymStore
      .getState()
      .gamificationEvents.filter((e) => e.category === 'treino');
    expect(finishEvents).toHaveLength(1);
    expect(useBayGymStore.getState().gamification.total_xp).toBe(25);
  });
});

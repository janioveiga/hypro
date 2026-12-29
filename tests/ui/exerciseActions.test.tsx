import { openTestDatabase } from '../storage/sqliteHarness';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import { WebHyproRepository } from '@/core/storage';
import {
  setBayGymRepositoryForTesting,
  useBayGymStore,
} from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

const state = useBayGymStore.getState;
let repo: WebHyproRepository;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-04T14:00:00Z'));
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({ activeExerciseExecutionId: null });
  await state().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
});
afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('starts exactly one session on two rapid clicks and keeps the selected exercise after reopening', async () => {
  render(<WorkoutTab />);
  const start = screen.getAllByRole('button', { name: 'Iniciar' })[0];
  await act(async () => {
    fireEvent.click(start);
    fireEvent.click(start);
  });
  expect(await repo.getWorkoutSessions()).toHaveLength(1);
  const id = state().activeExerciseExecutionId;
  expect(id).toBeTruthy();
  await act(async () => {
    await state().init();
  });
  expect(state().exerciseExecutions.find((e) => e.id === id)?.session_id).toBe(
    state().activeWorkoutSession?.id,
  );
});

it('returns to the same workout and saved progress when switching sessions', async () => {
  const a = await state().ensureActiveWorkoutSession('seg_upper_a');
  const id = state().exerciseExecutions[0].id;
  await state().finishExercise(id);
  state().selectSessionForToday('ter_lower_a');
  await state().ensureActiveWorkoutSession();
  state().selectSessionForToday('seg_upper_a');
  const back = await state().ensureActiveWorkoutSession();
  expect(back?.id).toBe(a?.id);
  expect(await repo.getWorkoutSessions()).toHaveLength(2);
  expect(
    state().exerciseExecutions.find((e) => e.id === id)?.encerramento,
  ).toBeDefined();
});

it('reports a failed start and allows a retry without an orphan session', async () => {
  vi.spyOn(repo, 'saveWorkoutSession').mockRejectedValueOnce(
    new Error('unavailable'),
  );
  render(<WorkoutTab />);
  const start = screen.getAllByRole('button', { name: 'Iniciar' })[0];
  await act(async () => {
    fireEvent.click(start);
  });
  expect(screen.getByRole('alert')).toHaveTextContent('abrir o exercício');
  expect(await repo.getWorkoutSessions()).toHaveLength(0);
  await act(async () => {
    fireEvent.click(start);
  });
  expect(await repo.getWorkoutSessions()).toHaveLength(1);
  expect(state().activeExerciseExecutionId).toBeTruthy();
});

it('rolls back the whole SQLite start when an exercise insert fails, then retries', async () => {
  const workout = await state().ensureActiveWorkoutSession();
  const rows = state().exerciseExecutions;
  const db = openTestDatabase(':memory:');
  try {
    await expect(
      db.repo.saveWorkoutSession(workout!, [...rows, rows[0]]),
    ).rejects.toThrow();
    expect(await db.repo.getWorkoutSessions()).toHaveLength(0);
    expect(await db.repo.getAllExerciseExecutions()).toHaveLength(0);
    await db.repo.saveWorkoutSession(workout!, rows);
    expect(await db.repo.getWorkoutSessions()).toEqual([workout]);
    expect(await db.repo.getAllExerciseExecutions()).toEqual(rows);
  } finally {
    db.close();
  }
});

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
  const startWorkout = screen.getByRole('button', { name: 'Iniciar treino' });
  await act(async () => {
    fireEvent.click(startWorkout);
    fireEvent.click(startWorkout);
  });
  expect(await repo.getWorkoutSessions()).toHaveLength(1);
  const startExercise = screen.getAllByRole('button', { name: 'Iniciar' })[0];
  await act(async () => {
    fireEvent.click(startExercise);
  });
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
  const startWorkout = screen.getByRole('button', { name: 'Iniciar treino' });
  await act(async () => {
    fireEvent.click(startWorkout);
  });
  expect(screen.getByRole('alert')).toHaveTextContent('iniciar o treino');
  expect(await repo.getWorkoutSessions()).toHaveLength(0);
  await act(async () => {
    fireEvent.click(startWorkout);
  });
  expect(await repo.getWorkoutSessions()).toHaveLength(1);
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Iniciar' })[0]);
  });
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
it('does not replace the cardio timer when starting an exercise series', async () => {
  await state().ensureActiveWorkoutSession();
  const cardio = await state().startCardioTimer(30);
  const id = state().exerciseExecutions[0].id;
  state().openExerciseRunner(id);
  render(<WorkoutTab />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar série' }));
  });
  expect(await repo.getActiveTimer()).toEqual(cardio);
  expect(screen.getByText(/cardio/i)).toBeInTheDocument();
});

it('keeps the exercise timer across conflicting starts and reports a failed start for retry', async () => {
  await state().ensureActiveWorkoutSession();
  const [first, second] = state().exerciseExecutions;
  state().openExerciseRunner(first.id);
  render(<WorkoutTab />);
  const start = screen.getByRole('button', { name: 'Iniciar série' });
  vi.spyOn(repo, 'saveActiveTimer').mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    fireEvent.click(start);
  });
  expect(screen.getByRole('alert')).toHaveTextContent('iniciar a série');
  expect(state().activeTimer).toBeNull();
  await act(async () => {
    fireEvent.click(start);
  });
  const timer = await repo.getActiveTimer();
  expect(timer?.kind).toBe('workout_set');
  await expect(state().startCardioTimer(25)).rejects.toThrow('Finalize');
  await expect(state().startSetTimer(second.id, 1)).rejects.toThrow('Finalize');
  expect(await repo.getActiveTimer()).toEqual(timer);
});

it('does not cancel cardio on finishing an independent manual workout', async () => {
  await state().ensureActiveWorkoutSession();
  const cardio = await state().startCardioTimer(25);
  await state().finishWorkoutSession();
  expect(state().activeTimer).toEqual(cardio);
  expect(await repo.getActiveTimer()).toEqual(cardio);
});

it('requires an explicit choice to stop a timer that no longer has a reachable exercise', async () => {
  await state().ensureActiveWorkoutSession();
  const expired = await state().startSetTimer('yesterday', 1);
  state().openExerciseRunner(state().exerciseExecutions[0].id);
  render(<WorkoutTab />);
  const click = async (name: string) =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
  await click('Iniciar série');
  expect(await repo.getActiveTimer()).toEqual(expired);
  await click('Encerrar cronômetro anterior');
  expect(await repo.getActiveTimer()).toBeNull();
  await click('Iniciar série');
  expect((await repo.getActiveTimer())?.ref_id).toContain(
    state().exerciseExecutions[0].id,
  );
});

it('only applies a decimal load forecast on request and saves the resulting set', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const session = (await state().ensureActiveWorkoutSession('seg_upper_a'))!;
  const ex = state().exerciseExecutions[0];
  const started_at = '2026-12-28T14:00:00Z';
  const finished_at = '2026-12-28T14:30:00Z';
  useBayGymStore.setState({
    workoutSessions: [...state().workoutSessions, {
      ...session, id: 'past', started_at, finished_at, date: '2026-12-28',
      status: 'completed', tempo_total_treino_min: 30,
    }],
    exerciseExecutions: [...state().exerciseExecutions, {
      ...ex, id: 'previous', session_id: 'past', prescribed_sets: 1,
    }],
    setLogs: [{
      id: 'old', exercise_execution_id: 'previous', set_index: 1,
      tipo_serie: 'trabalho', status_serie: 'concluida', carga_kg: 30.3,
      reps_feitas: ex.prescribed_reps_max, rir_real: ex.prescribed_rir_min,
      amplitude_rom: 'completa', tempo_execucao_serie_seg: 20, descanso_real_seg: 60,
      fadiga_alta_serie: false, dor_0_10: null, red_flags: [], started_at, finished_at,
    }],
  });
  state().openExerciseRunner(ex.id);
  render(<WorkoutTab />);
  fireEvent.click(screen.getByRole('button', {name: /^Série 1\b/}));
  expect(screen.getByText(/Previsão de carga · 30,3 kg/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Registrar série sem cronômetro'));
  const field = screen.getByLabelText('Carga em quilogramas');
  expect(field).not.toHaveValue(30.3);
  fireEvent.click(screen.getByText('Usar previsão de 30,3 kg'));
  expect(field).toHaveValue(30.3);
  expect(field).toBeValid();
  await act(async () => { fireEvent.click(screen.getByRole('button', {name: /^Salvar Série 1/})); });
  expect((await repo.getAllSetLogs())[0]?.carga_kg).toBe(30.3);
});

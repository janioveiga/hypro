import {openTestDatabase} from '../storage/sqliteHarness';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import { WebHyproRepository, exportBackupJson, validateAndImportBackupJson } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

const store = useBayGymStore.getState;
let repo: WebHyproRepository;
beforeEach(async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-04T14:00:00Z'));
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  await store().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
  await store().ensureActiveWorkoutSession('seg_upper_a');
  store().openExerciseRunner(store().exerciseExecutions[0].id);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setBayGymRepositoryForTesting(null);
});

async function click(name: string | RegExp) {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
}

it('ends just the exercise, preserves a timed series and its rest across JSON and supports resuming', async () => {
  const readBack = vi.spyOn(repo, 'getLastWorkingLoadsByExercise');
  render(<WorkoutTab />);
  await click(/^Série 1 /);
  await click('Iniciar série');
  vi.setSystemTime(new Date('2027-01-04T14:00:25Z'));
  await click('Finalizar série e iniciar descanso');
  await click('Salvar Série 1');
  expect(readBack).not.toHaveBeenCalled();
  expect(store().lastWorkingLoads).toEqual(await repo.getLastWorkingLoadsByExercise());
  const saved = store().setLogs[0];
  const xp = store().gamification.total_xp;
  vi.setSystemTime(new Date('2027-01-04T14:01:09Z'));
  await click('Encerrar exercício');
  expect(screen.getByText('Encerrado antecipadamente')).toBeInTheDocument();
  expect(store().activeWorkoutSession?.status).toBe('in_progress');
  expect(store().gamification.total_xp).toBe(xp);
  expect(await repo.getActiveTimer()).toBeNull();
  const restored = new WebHyproRepository({ forceMemory: true });
  await validateAndImportBackupJson(restored, await exportBackupJson(repo));
  expect(await restored.getAllSetLogs()).toEqual([{ ...saved, tempo_execucao_serie_seg: 25, descanso_real_seg: 44 }]);
  expect((await restored.getAllExerciseExecutions())[0]).toMatchObject({
    concluido_direto: false,
    encerramento: { tipo: 'antecipado', registrado_em: '2027-01-04T14:01:09.000Z' },
  });
  const review = createReviewPacket(await restored.exportSnapshot(), store().todayIso);
  expect(review.resumo_logs.treino[0].exercicios[0].encerramento?.tipo).toBe('antecipado');
  await click('Retomar exercício');
  expect(store().activeExerciseExecutionId).toBe(saved.exercise_execution_id);
  expect((await repo.getAllExerciseExecutions())[0].encerramento).toBeUndefined();
  expect(store().setLogs).toHaveLength(1);
});

it('can save the last set when finishing and distinguishes completion from stopping early', async () => {
  render(<WorkoutTab />);
  await click(/^Série 1 /);
  const target = store().exerciseExecutions[0].prescribed_sets;
  for (let i = 1; i <= target; i++) {
    await click('Registrar série sem cronômetro');
    if (i < target) await click(new RegExp('^Salvar Série ' + i));
  }
  await click('Encerrar exercício');
  await click('Salvar série e encerrar');
  expect((await repo.getAllExerciseExecutions())[0].encerramento?.tipo).toBe('concluido');
  expect(await repo.getAllSetLogs()).toHaveLength(target);
  expect(store().activeExerciseExecutionId).toBeNull();
});

it('confirms before stopping an unfinished set and never invents a completed set', async () => {
  render(<WorkoutTab />);
  await click('Iniciar série');
  await click('Encerrar exercício');
  await click('Cancelar');
  expect(store().activeTimer?.kind).toBe('workout_set');
  await click('Encerrar exercício');
  await click('Encerrar sem registrar esta série');
  expect(await repo.getActiveTimer()).toBeNull();
  expect(await repo.getAllSetLogs()).toHaveLength(0);
  expect((await repo.getAllExerciseExecutions())[0].encerramento?.tipo).toBe('antecipado');
});

it('keeps unrelated timers running and ignores duplicate requests', async () => {
  const [first, second] = store().exerciseExecutions;
  const timer = await store().startSetTimer(second.id, 1);
  await store().finishExercise(first.id);
  await store().finishExercise(first.id);
  expect(await repo.getActiveTimer()).toEqual(timer);
  expect(store().gamification.total_xp).toBe(0);
  expect((await repo.getAllExerciseExecutions())[1].encerramento).toBeUndefined();
});

it('keeps the series and rest timer available if saving the exercise fails', async () => {
  render(<WorkoutTab />);
  await click(/^Série 1 /);
  await click('Iniciar série');
  await click('Finalizar série e iniciar descanso');
  await click('Salvar Série 1');
  const saved = store().setLogs[0];
  vi.spyOn(repo, 'saveExerciseExecution').mockRejectedValueOnce(new Error('storage unavailable'));
  await click('Encerrar exercício');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(store().activeExerciseExecutionId).toBe(saved.exercise_execution_id);
  expect((await repo.getActiveTimer())?.kind).toBe('workout_rest');
  expect((await repo.getAllSetLogs())[0]).toEqual(saved);
  await click('Encerrar exercício');
  expect(store().activeExerciseExecutionId).toBeNull();
  expect(await repo.getActiveTimer()).toBeNull();
  expect(await repo.getAllSetLogs()).toHaveLength(1);
});

it('does not count skipped, extra or warm-up entries as prescribed working sets', async () => {
  render(<WorkoutTab />);
  await click('Registrar série sem cronômetro');
  await click(/^Salvar Aquecimento 1/);
  await click(/^Série 1 /);
  await click('Pular');
  await click('Série extra');
  await click('Registrar série sem cronômetro');
  await click(/^Salvar Série extra 1/);
  await click('Encerrar exercício');
  expect((await repo.getAllExerciseExecutions())[0].encerramento?.tipo).toBe('antecipado');
  expect(await repo.getAllSetLogs()).toHaveLength(3);
});

it('rolls back the exercise and rest if SQLite fails while clearing the timer', async () => {
  const database = openTestDatabase(':memory:');
  try {
    await database.repo.replaceAllData(await repo.exportSnapshot());
    setBayGymRepositoryForTesting(database.repo);
    render(<WorkoutTab />);
    await click(/^Série 1 /);
    await click('Iniciar série');
    await click('Finalizar série e iniciar descanso');
    await click('Salvar Série 1');
    vi.setSystemTime(new Date('2027-01-04T14:00:23Z'));
    const before = await database.repo.exportSnapshot();
    database.exec("CREATE TRIGGER fail_clear BEFORE DELETE ON active_timers BEGIN SELECT RAISE(ABORT, 'test'); END");
    await click('Encerrar exercício');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(await database.repo.exportSnapshot()).toEqual(before);
    expect(store().activeTimer).toEqual(before.active_timer);
    database.exec('DROP TRIGGER fail_clear');
    await click('Encerrar exercício');
    expect(await database.repo.getActiveTimer()).toBeNull();
    expect((await database.repo.getAllSetLogs())[0].descanso_real_seg).toBe(23);
    expect(store().setLogs).toEqual(await database.repo.getAllSetLogs());
    expect(store().activeExerciseExecutionId).toBeNull();
  } finally {
    database.close();
  }
});

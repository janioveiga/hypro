import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ActiveExerciseRunner } from '@/components/tabs/ActiveExerciseRunner';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { WebHyproRepository } from '@/core/storage';
import type { ExerciseExecutionLog } from '@/core/types/logs';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setBayGymRepositoryForTesting(null);
});

it('restores the timed set and persists its original execution and elapsed rest after reopening', async () => {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({ activeTimer: null, setLogs: [], exerciseExecutions: [] });

  const day = resolveDailyPlan(createValidSamplePlan(), '2027-01-04');
  const prescribed = day.session!.exercicios[0];
  const execution: ExerciseExecutionLog = {
    id: 'timer-exercise',
    session_id: 'timer-session',
    exercicio_id: prescribed.exercicio_id,
    substituted_exercicio_id: null,
    substitution_reason: null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: 3,
    prescribed_reps_min: 8,
    prescribed_reps_max: 12,
    prescribed_rir_min: 1,
    prescribed_rir_max: 3,
    prescribed_rest_seg: 120,
  };
  const timedSetIndex = prescribed.aquecimento_resolvido.length + 2;
  const startedAt = '2027-01-04T12:00:00.000Z';
  const finishedAt = '2027-01-04T12:00:34.000Z';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(startedAt));
  await useBayGymStore.getState().startSetTimer(execution.id, timedSetIndex);

  const runner = (
    <ActiveExerciseRunner
      execution={execution}
      prescribed={prescribed}
      incluirCalibracaoRir={false}
      onClose={() => {}}
    />
  );
  const exercising = render(runner);
  vi.setSystemTime(new Date(finishedAt));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar série e iniciar descanso' }));
  });
  exercising.unmount();

  const persisted = await repo.getActiveTimer();
  expect(persisted).toMatchObject({
    kind: 'workout_rest',
    started_at: finishedAt,
    set_execution: { started_at: startedAt, elapsed_sec: 34 },
  });
  useBayGymStore.setState({ activeTimer: persisted });

  vi.setSystemTime(new Date('2027-01-04T12:01:00.000Z'));
  render(runner);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Série 2' }));
  });
  expect(useBayGymStore.getState().setLogs[0]).toMatchObject({
    set_index: timedSetIndex,
    started_at: startedAt,
    finished_at: finishedAt,
    tempo_execucao_serie_seg: 34,
    descanso_real_seg: null,
  });
  vi.setSystemTime(new Date('2027-01-04T12:01:14.000Z'));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar descanso' }));
  });
  expect(useBayGymStore.getState().setLogs[0].descanso_real_seg).toBe(40);
  expect((await repo.getAllSetLogs())[0].descanso_real_seg).toBe(40);
}, 15_000);

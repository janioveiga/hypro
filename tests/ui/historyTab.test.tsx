import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import HistoryTab from '@/components/tabs/HistoryTab';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import type { CardioLog, WorkoutSessionLog } from '@/core/types/logs';

afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
});

it('edits a past cardio in local storage and refreshes its duration in history', async () => {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  const cardio: CardioLog = {
    id: 'old-cardio', date: '2026-12-01', modalidade: 'Bicicleta',
    intensidade: 'moderada', impacto: 'baixo', relacao_treino: 'descanso',
    is_alternativo: true, duracao_meta_min: 20, duracao_real_seg: 1200, tempo_prolongado_seg: 0,
    started_at: '2026-12-01T12:00:00Z', finished_at: '2026-12-01T12:20:00Z',
  };
  await repo.saveCardioLog(cardio);
  useBayGymStore.setState({ todayIso: '2027-01-04', allCardioLogs: [cardio], todayCardioLogs: [] });
  render(<HistoryTab />);
  expect(screen.getByRole('heading', { name: '1 de dezembro de 2026' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Editar cardio' }));
  const editor = within(screen.getByRole('form', { name: 'Editar registro' }));
  fireEvent.change(editor.getByLabelText('Duração sem prolongamento em segundos'), { target: { value: '1800' } });
  fireEvent.click(editor.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar registro' })).toBeNull());
  expect((await repo.getCardioLogs())[0]).toMatchObject({ duracao_real_seg: 1800, intensidade: 'moderada' });
  expect(useBayGymStore.getState().todayCardioLogs).toEqual([]);
  expect(screen.getAllByText(/30 minutos/).length).toBeGreaterThan(0);
});

it('expands each exercise independently without losing the set editor', () => {
  const date = '2026-12-01';
  const session: WorkoutSessionLog = {
    id: 'w',
    date,
    plan_version: 1,
    sessao_id: 's',
    tempo_total_treino_min: 30,
    status: 'completed',
    started_at: date + 'T09:00:00Z',
    finished_at: date + 'T09:30:00Z',
    override_type_applied: null,
  };
  const execution = {
    id: 'e',
    session_id: 'w',
    exercicio_id: 'supino',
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
  const set = {
    id: 'a',
    exercise_execution_id: 'e',
    set_index: 1,
    tipo_serie: 'trabalho' as const,
    status_serie: 'concluida' as const,
    carga_kg: 20,
    reps_feitas: 8,
    rir_real: null,
    tempo_execucao_serie_seg: 60,
    descanso_real_seg: 120,
    amplitude_rom: null,
    fadiga_alta_serie: false,
    dor_0_10: null,
    red_flags: [],
    started_at: session.started_at,
    finished_at: session.finished_at,
  };

  useBayGymStore.setState({
    todayIso: date, workoutSessions: [session], allCardioLogs: [],
    exerciseExecutions: [execution, { ...execution, id: 'e2', exercicio_id: 'remada', ordem_executada: 2 }],
    setLogs: [set, { ...set, id: 'b', exercise_execution_id: 'e2' }],
  });
  render(<HistoryTab />);
  fireEvent.click(screen.getByText('Exercícios e séries'));
  const first = screen.getByText('supino');
  const second = screen.getByText('remada');
  expect(first.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(first);
  expect(first.closest('details')).toHaveAttribute('open');
  expect(second.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(second);
  fireEvent.click(first);
  expect(first.closest('details')).not.toHaveAttribute('open');
  expect(second.closest('details')).toHaveAttribute('open');
  fireEvent.click(within(second.closest('details')!).getByRole('button', { name: 'Editar série 1' }));
  expect(screen.getByRole('form', { name: 'Editar registro' })).toBeInTheDocument();
});

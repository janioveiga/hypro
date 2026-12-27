import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import HistoryTab from '@/components/tabs/HistoryTab';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import type { CardioLog } from '@/core/types/logs';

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

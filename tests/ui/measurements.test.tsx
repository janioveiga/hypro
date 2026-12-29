import { it, expect, afterEach, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import Measurements from '@/components/measurements/Measurements';
import {
  useBayGymStore,
  setBayGymRepositoryForTesting,
} from '@/state/useBayGymStore';
import { WebHyproRepository } from '@/core/storage';
import { withMeasurements } from '@/core/engine/measurements';
const todayIso = '2027-01-10';
afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
});
it('saves a decimal measurement on a chosen date without changing existing check-in answers or awarding XP', async () => {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  const today = {
    ...withMeasurements(undefined, todayIso, todayIso, { cintura_cm: 70 }),
    fadiga_1_5: 2 as const,
  };
  await repo.saveDailyCheckin(today);
  useBayGymStore.setState({
    todayIso,
    todayCheckin: today,
    recentCheckins: [today],
  });
  render(<Measurements back={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Braço direito/), {
    target: { value: '30,5' },
  });
  fireEvent.click(screen.getByText('Salvar medidas'));
  await screen.findByText('Medidas salvas');
  expect(await repo.getDailyCheckins()).toEqual([
    { ...today, braco_direito_cm: 30.5 },
  ]);
  fireEvent.change(screen.getByLabelText('Data da medição'), {
    target: { value: '2027-01-01' },
  });
  fireEvent.change(screen.getByLabelText(/Tórax/), { target: { value: '98' } });
  fireEvent.click(screen.getByText('Salvar medidas'));
  await screen.findByText('Medidas salvas');
  expect(await repo.getDailyCheckins()).toHaveLength(2);
  expect(await repo.getGamificationEvents()).toHaveLength(0);
});

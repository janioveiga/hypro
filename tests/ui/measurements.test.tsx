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
it('compares observations in date order, excluding gaps and never mixing body sites', () => {
  const recentCheckins = [
    withMeasurements(undefined, todayIso, todayIso, { braco_direito_cm: 32.5 }),
    withMeasurements(undefined, '2027-01-03', todayIso, {
      braco_esquerdo_cm: 29,
    }),
    withMeasurements(undefined, '2027-01-01', todayIso, {
      braco_direito_cm: 31,
    }),
  ];
  useBayGymStore.setState({ todayIso, recentCheckins });
  render(<Measurements back={vi.fn()} />);
  fireEvent.click(
    screen.getByRole('combobox', { name: 'Medida para comparar' }),
  );
  fireEvent.click(screen.getByRole('option', { name: 'Braço direito' }));
  expect(screen.getByText(/\+1,5 cm/)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: /10 de janeiro de 2027 · 32,5 cm/ }),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: /3 de janeiro/ })).toBeNull();
});

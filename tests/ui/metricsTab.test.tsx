import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MetricsTab } from '@/components/tabs/MetricsTab';
import { useBayGymStore } from '@/state/useBayGymStore';

afterEach(cleanup);

it('changes the period and exposes missing and recorded daily values in the store', () => {
  useBayGymStore.setState({
    todayIso: '2027-01-04',
    recentSleepLogs: [
      { id: 'sleep-a', date: '2027-01-04', horas_sono: 8, qualidade_sono: 4, observacao: null },
      { id: 'sleep-b', date: '2026-12-15', horas_sono: 7, qualidade_sono: 4, observacao: null },
    ],
  });
  render(<MetricsTab />);

  const sleep = within(screen.getByRole('region', { name: 'Média de sono' }));
  expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');
  expect(sleep.getByText('1 de 7 dias registrados')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '28 dias' }));
  expect(screen.getByRole('button', { name: '28 dias' })).toHaveAttribute('aria-pressed', 'true');
  expect(sleep.getByText('2 de 28 dias registrados')).toBeInTheDocument();
  expect(sleep.getByText('7,5 horas')).toBeInTheDocument();

  fireEvent.click(sleep.getByText('Valores por dia'));
  expect(sleep.getByText('Valores por dia').closest('details')).toHaveAttribute('open');
  expect(sleep.getByText('15 de dezembro de 2026')).toBeVisible();
  expect(sleep.getAllByText('Sem registro')[0]).toBeVisible();
});

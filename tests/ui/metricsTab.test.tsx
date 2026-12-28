import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

it('reveals daily values on demand with the pointer and arrow keys', async () => {
  useBayGymStore.setState({
    todayIso: '2027-01-04',
    recentSleepLogs: [
      { id: 'sleep-chart', date: '2027-01-03', horas_sono: 7, qualidade_sono: 4, observacao: null },
    ],
  });
  render(<MetricsTab />);

  const chart = within(screen.getByRole('group', { name: 'Gráfico diário de média de sono' }));
  const recorded = chart.getByRole('button', { name: '3 de janeiro de 2027 · 7 horas' });
  const missing = chart.getByRole('button', { name: '4 de janeiro de 2027 · Sem registro' });
  expect(screen.queryByText('03/01 · 7 horas')).not.toBeInTheDocument();
  fireEvent.click(recorded);
  expect(recorded).toHaveAttribute('aria-pressed', 'true');
  await waitFor(() => expect(screen.getByText('03/01 · 7 horas')).toBeVisible());
  fireEvent.keyDown(recorded, { key: 'ArrowRight' });
  expect(missing).toHaveFocus();
  expect(missing).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('04/01 · Sem registro')).toBeVisible();
  const sleepCard = within(screen.getByRole('region', { name: 'Média de sono' }));
  fireEvent.click(sleepCard.getByRole('button', { name: 'Dia anterior' }));
  expect(recorded).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(recorded);
  await waitFor(() => expect(screen.queryByText('03/01 · 7 horas')).not.toBeInTheDocument());
});

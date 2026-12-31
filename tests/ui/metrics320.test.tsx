import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MetricsTab } from '@/components/tabs/MetricsTab';
import { ProtocolTab } from '@/components/tabs/ProtocolTab';
import { keys } from '@/core/storage/profileSettings';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/core/storage/saveJsonFile', () => ({ saveJsonFile: vi.fn() }));

let initialState: ReturnType<typeof useBayGymStore.getState>;

beforeEach(() => {
  initialState = useBayGymStore.getState();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.removeItem(keys.showCalories);
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
});

describe('GymBay 3.20 Métricas e relatórios (D1–D6)', () => {
  it('D2/D3: groups indicators into semantic sections, toggles Alimentação, and distinguishes 0 from Sem registro', () => {
    localStorage.setItem(keys.showCalories, 'true');
    useBayGymStore.setState({
      todayIso: '2027-01-10',
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      allCardioLogs: [],
      allHydrationLogs: [],
      recentSleepLogs: [],
      recentCheckins: [],
    });
    const view = render(<MetricsTab />);

    expect(screen.getByRole('region', { name: 'Desempenho' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recuperação' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Alimentação' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Composição corporal' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Relatórios' })).toBeInTheDocument();
    expect(screen.getByText(/Contadores exibem 0 quando ainda não há sessões/i)).toBeInTheDocument();

    const perf = within(screen.getByRole('region', { name: 'Desempenho' }));
    expect(perf.getAllByText('0').length).toBeGreaterThanOrEqual(1);
    expect(within(screen.getByRole('region', { name: 'Tempo real de cardio' })).getByText('Sem registro')).toBeInTheDocument();

    const body = within(screen.getByRole('region', { name: 'Composição corporal' }));
    expect(body.getAllByText('Sem registro').length).toBe(2);
    expect(body.queryByText(/0 kg/i)).toBeNull();

    // Opens Detalhes do indicador when no chart is plotted
    const workoutsCard = screen.getByRole('region', { name: 'Treinos concluídos' });
    fireEvent.click(within(workoutsCard).getByText('Detalhes do indicador'));
    expect(within(workoutsCard).getByText(/Origem: Treinos concluídos/i)).toBeVisible();
    view.unmount();

    // Respects optional calorie preference
    localStorage.setItem(keys.showCalories, 'false');
    render(<MetricsTab />);
    expect(screen.queryByRole('region', { name: 'Alimentação' })).toBeNull();
  });

  it('D4/D5: renders sparkline only with >=2 recorded days, with text alternative, units, period and source on tap', async () => {
    useBayGymStore.setState({
      todayIso: '2027-01-10',
      recentSleepLogs: [
        { id: 's1', date: '2027-01-09', horas_sono: 7, qualidade_sono: 4, observacao: null },
      ],
    });
    const first = render(<MetricsTab />);
    const sleepOne = within(screen.getByRole('region', { name: 'Média de sono' }));
    expect(sleepOne.queryByText(/Tendência no período/i)).toBeNull();
    expect(sleepOne.getByText(/Registre ao menos 2 dias/i)).toBeInTheDocument();
    expect(first.container.querySelector('.metric-sparkline')).toBeNull();
    first.unmount();

    useBayGymStore.setState({
      recentSleepLogs: [
        { id: 's1', date: '2027-01-09', horas_sono: 7, qualidade_sono: 4, observacao: null },
        { id: 's2', date: '2027-01-10', horas_sono: 8, qualidade_sono: 5, observacao: null },
      ],
    });
    const second = render(<MetricsTab />);
    const sleepCard = screen.getByRole('region', { name: 'Média de sono' });
    expect(sleepCard.querySelector('.metric-sparkline')).toBeTruthy();
    expect(within(sleepCard).getByText(/Tendência no período: mínimo 7 horas · máximo 8 horas/i)).toBeInTheDocument();

    const chart = within(within(sleepCard).getByRole('group', { name: 'Gráfico diário de média de sono' }));
    fireEvent.click(chart.getByRole('button', { name: /10 de janeiro de 2027/i }));
    const toolbar = sleepCard.querySelector('.metrics-chart-toolbar') as HTMLElement;
    expect(toolbar).toBeTruthy();
    await waitFor(() =>
      expect(within(toolbar).getByText(/Período: 04\/01 a 10\/01 \(7 dias\) · Origem: Registros de sono/i)).toBeVisible()
    );
    second.unmount();
  });

  it('D6: reuses DailyReports in MetricsTab and keeps it in ProtocolTab with filters, cancel, and exact JSON without extra keys', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    setBayGymRepositoryForTesting(repo);
    const state = useBayGymStore.getState;
    await state().init();
    await state().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
    await state().addHydration(300);

    const metricsView = render(<MetricsTab />);
    fireEvent.click(screen.getByText('Relatórios diários'));
    expect(await screen.findByText('300 ml')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Personalizar e exportar'));

    // Verify range & loose day filter buttons exist
    fireEvent.click(screen.getByRole('button', { name: 'Período' }));
    expect(screen.getByLabelText('Primeiro dia')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dias avulsos' }));
    expect(screen.getByLabelText('Escolher dia')).toBeInTheDocument();
    const todayBtn = screen.getByRole('button', { name: state().todayIso.split('-').reverse().join('/') });
    fireEvent.click(todayBtn);

    fireEvent.click(screen.getByText(/^Água ·/));
    fireEvent.click(screen.getByText('Volume de água ingerido'));
    fireEvent.click(screen.getByText('Preparar relatório (1)'));
    await screen.findByText('Confirmar exportação do relatório');
    expect(saveJsonFile).not.toHaveBeenCalled();

    // Cancel (Rever seleção) must not export
    fireEvent.click(screen.getByRole('button', { name: /^Rever seleção$/i }));
    await waitFor(() => expect(screen.queryByText('Confirmar exportação do relatório')).toBeNull());
    expect(saveJsonFile).not.toHaveBeenCalled();

    // Prepare again, confirm and verify exact JSON without extra fields
    fireEvent.click(screen.getByText('Preparar relatório (1)'));
    const confirm = await screen.findByText('Confirmar exportação do relatório');
    fireEvent.click(screen.getByText('Ver arquivo JSON'));
    const raw = document.querySelector('pre')!.textContent!;
    const parsed = JSON.parse(raw);
    expect(parsed.data).toEqual({ hydration_logs: [{ date: state().todayIso, agua_ml: 300 }] });
    expect(parsed).not.toHaveProperty('apiKey');
    expect(parsed).not.toHaveProperty('user_profile');
    expect(parsed).not.toHaveProperty('estimated_daily_kcal');
    fireEvent.click(confirm);
    await waitFor(() => expect(saveJsonFile).toHaveBeenCalledWith(expect.stringContaining('.json'), raw));
    metricsView.unmount();

    // Also kept in ProtocolTab
    render(<ProtocolTab />);
    expect(screen.getByText('Relatórios diários')).toBeInTheDocument();
  });
});

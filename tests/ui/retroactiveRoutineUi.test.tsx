import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HydrationTab } from '@/components/tabs/HydrationTab';
import { MacrosTab } from '@/components/tabs/MacrosTab';
import { SleepTab } from '@/components/tabs/SleepTab';
import { SelfAssessmentTab } from '@/components/tabs/SelfAssessmentTab';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

let initialState: ReturnType<typeof useBayGymStore.getState>;
let repo: WebHyproRepository;

beforeEach(async () => {
  initialState = useBayGymStore.getState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-12T12:00:00.000Z'));
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: true,
    todayIso: '2027-01-12',
    todayHydrationLogs: [],
    allHydrationLogs: [],
    todayMeals: [],
    yesterdayMeals: [],
    allMealLogs: [],
    todaySleepLog: null,
    recentSleepLogs: [],
    todayCheckin: null,
    recentCheckins: [],
  });
  await useBayGymStore.getState().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
  useBayGymStore.setState({ todayIso: '2027-01-12' });
});

afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('GymBay 3.24 — Retroactive date selector across Water, Meals, Sleep & Self-Assessment tabs', () => {
  it('HydrationTab: switches to a previous date, logs water for that day without changing today, and returns to today', async () => {
    render(<HydrationTab />);

    const nextBtn = screen.getByRole('button', { name: /Próximo dia/i });
    expect(nextBtn).toBeDisabled();

    // Go back 1 day (2027-01-11)
    fireEvent.click(screen.getByRole('button', { name: /Dia anterior/i }));
    expect(nextBtn).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Voltar para hoje/i })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /\+500/i }));
    });

    expect(useBayGymStore.getState().todayHydrationLogs).toHaveLength(0);
    expect(useBayGymStore.getState().allHydrationLogs).toHaveLength(1);
    expect(useBayGymStore.getState().allHydrationLogs[0].date).toBe('2027-01-11');
    expect(screen.getByText('500 mililitros')).toBeInTheDocument();

    // Return to today -> shows 0 ml
    fireEvent.click(screen.getByRole('button', { name: /Voltar para hoje/i }));
    expect(screen.getByText('0 mililitros')).toBeInTheDocument();
  });

  it('MacrosTab: picks an arbitrary past date via date input, logs a forgotten meal there, and copies from the day before it', async () => {
    // Seed a meal on 2027-01-09 so copying on 2027-01-10 pulls from 2027-01-09
    await useBayGymStore.getState().addMealLog({
      date: '2027-01-09',
      nome_refeicao: 'Café base',
      carboidrato_g: 50,
      fibras_g: 6,
      proteina_g: 30,
      gordura_g: 10,
      calorias_kcal: 410,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [],
    });

    render(<MacrosTab />);

    const dateInput = screen.getByLabelText(/Escolher data/i) as HTMLInputElement;
    expect(dateInput.max).toBe('2027-01-12');

    // Change date to 2027-01-10
    fireEvent.change(dateInput, { target: { value: '2027-01-10' } });

    // Log a forgotten meal manually on 2027-01-10
    fireEvent.change(screen.getByLabelText(/Nome da refeição/i), {
      target: { value: 'Jantar esquecido' },
    });
    fireEvent.change(screen.getByLabelText(/Proteína em gramas/i), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/Carboidratos em gramas/i), { target: { value: '60' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar refeição/i }));
    });

    const meals10 = useBayGymStore
      .getState()
      .allMealLogs.filter((m) => m.date === '2027-01-10');
    expect(meals10).toHaveLength(1);
    expect(meals10[0].nome_refeicao).toBe('Jantar esquecido');
    expect(useBayGymStore.getState().todayMeals).toHaveLength(0);
    expect(screen.getByText('Jantar esquecido')).toBeInTheDocument();

    // Copy from previous day (2027-01-09 -> 2027-01-10)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copiar do dia anterior/i }));
    });
    expect(
      useBayGymStore.getState().allMealLogs.filter((m) => m.date === '2027-01-10')
    ).toHaveLength(2);
  });

  it('SleepTab: saves sleep for a past date and reloads independent values when switching dates', async () => {
    await useBayGymStore.getState().saveSleepLog(8.5, 5, 'Noite ótima', '2027-01-12');
    render(<SleepTab />);

    // Switch to yesterday (2027-01-11)
    fireEvent.click(screen.getByRole('button', { name: /Dia anterior/i }));
    fireEvent.change(screen.getByLabelText(/Horas estimadas de sono/i), {
      target: { value: '6' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar sono/i }));
    });

    const logs = useBayGymStore.getState().recentSleepLogs;
    expect(logs.find((s) => s.date === '2027-01-11')?.horas_sono).toBe(6);
    expect(logs.find((s) => s.date === '2027-01-12')?.horas_sono).toBe(8.5);
  });

  it('SelfAssessmentTab: edits and saves a past check-in without touching today check-in', async () => {
    await useBayGymStore.getState().saveDailyCheckin({ fadiga_1_5: 1 }, '2027-01-12');
    render(<SelfAssessmentTab />);

    const dateInput = screen.getByLabelText(/Escolher data/i) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2027-01-10' } });

    fireEvent.click(screen.getByRole('button', { name: /Fadiga alta/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar autoavaliação/i }));
    });

    const checkins = useBayGymStore.getState().recentCheckins;
    expect(checkins.find((c) => c.date === '2027-01-10')?.fadiga_1_5).toBe(4);
    expect(checkins.find((c) => c.date === '2027-01-12')?.fadiga_1_5).toBe(1);
  });
});

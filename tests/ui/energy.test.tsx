import { afterEach, expect, it } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react';
import { EnergyToday } from '@/components/Energy';
import { MetricsTab } from '@/components/tabs/MetricsTab';
import type { CardioLog, DailyCheckinLog, MealLog } from '@/core/types/logs';
import { useBayGymStore } from '@/state/useBayGymStore';

const date = '2027-01-04';
const meal: MealLog = {
  id: 'meal',
  date,
  logged_at: date + 'T10:30:00Z',
  nome_refeicao: 'Almoço',
  carboidrato_g: 60,
  fibras_g: 3,
  proteina_g: 25,
  gordura_g: 10,
  calorias_kcal: 430,
  origem_registro: 'manual',
  confianca_ia: null,
  itens: [],
};
const cardio: CardioLog = {
  id: 'cardio',
  date,
  modalidade: 'Bicicleta',
  intensidade: 'moderada',
  impacto: 'baixo',
  relacao_treino: 'descanso',
  is_alternativo: true,
  duracao_meta_min: 30,
  duracao_real_seg: 1800,
  tempo_prolongado_seg: 0,
  started_at: date + 'T10:00:00Z',
  finished_at: date + 'T10:30:00Z',
};
const weight: DailyCheckinLog = {
  id: 'weight',
  date,
  fadiga_1_5: null,
  nota_excecao_tipo: 'nenhuma',
  nota_excecao_texto: null,
  creatina_tomada: null,
  peso_jejum_kg: 60,
  cintura_cm: null,
};
const base = useBayGymStore.getState();
afterEach(() => {
  cleanup();
  useBayGymStore.setState(base);
});
const completeProfile = {
  idade: 25,
  sexo: 'feminino',
  altura_cm: 165,
  peso_inicial_kg: null,
} as NonNullable<typeof base.userProfile>;

it('updates the balance on Hoje and explains which energy is counted', async () => {
  useBayGymStore.setState({
    userProfile: completeProfile,
    todayIso: date,
    todayMeals: [meal],
    todayCardioLogs: [cardio],
    recentCheckins: [],
  });
  render(<EnergyToday />);
  expect(screen.getByText('Falta o peso')).toBeVisible();
  expect(screen.getByText('Consumidas 430')).toBeVisible();
  act(() => useBayGymStore.setState({ recentCheckins: [weight] }));
  await waitFor(() => expect(screen.getByText('-1.065 calorias')).toBeVisible());
  const card = screen.getByLabelText('Calorias de hoje');
  expect(card).toHaveTextContent('Gasto basal 1.345');
  expect(card).toHaveTextContent('Atividades 150');
  fireEvent.click(screen.getByText('Saldo estimado de hoje'));
  expect(screen.getByText(/gasto em repouso/)).toBeVisible();
  act(() =>
    useBayGymStore.setState({ todayMeals: [{ ...meal, calorias_kcal: 1600 }] }),
  );
  await waitFor(() => expect(screen.getByText('105 calorias')).toBeVisible());
});
it('filters the calorie history by period and allows earlier days without losing records', () => {
  useBayGymStore.setState({
    userProfile: { ...completeProfile, peso_inicial_kg: 60 },
    todayIso: date,
    allMealLogs: [
      meal,
      { ...meal, id: 'old', date: '2026-12-25', calorias_kcal: 500 },
      { ...meal, id: 'older', date: '2026-10-01', calorias_kcal: 600 },
    ],
    recentCheckins: [weight],
    allCardioLogs: [cardio],
  });
  render(<MetricsTab />);
  const history = () =>
    within(screen.getByRole('region', { name: 'Histórico de calorias' }));
  expect(history().getByText('-1.065 calorias')).toBeVisible();
  expect(history().queryByText('-845 calorias')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '28 dias' }));
  expect(history().getByText('-845 calorias')).toBeVisible();
  expect(history().queryByText('-745 calorias')).toBeNull();
  fireEvent.click(
    history().getByRole('button', { name: 'Ver dias anteriores' }),
  );
  expect(history().getByText('-745 calorias')).toBeVisible();
  fireEvent.click(history().getByRole('button', { name: 'Voltar ao período' }));
  expect(history().queryByText('-745 calorias')).toBeNull();
});

it('hides both counters without deleting meal records, including after remount', async () => {
  const { CaloriePreference } = await import('@/components/CaloriePreference');
  useBayGymStore.setState({
    userProfile: { ...completeProfile, peso_inicial_kg: 60 },
    todayIso: date,
    todayMeals: [meal],
    allMealLogs: [meal],
  });
  const mount = () => render(<><CaloriePreference/><EnergyToday/><MetricsTab/></>);
  const button = () => screen.getByRole('switch',{name:'Contador de calorias'});
  mount();
  fireEvent.click(button());
  cleanup();
  mount();
  expect(button()).toHaveAttribute('aria-checked','false');
  expect(screen.queryByLabelText('Calorias de hoje')).toBeNull();
  expect(screen.queryByLabelText('Histórico de calorias')).toBeNull();
  fireEvent.click(button());
  expect(screen.getByLabelText('Calorias de hoje')).toHaveTextContent('-915 calorias');
  expect(screen.getByLabelText('Histórico de calorias')).toHaveTextContent('-915 calorias');
  localStorage.clear();
});

it('shows basal separately from exercise and includes it once in Hoje and Métricas', () => {
  const profile = { idade: 25, sexo: 'feminino', altura_cm: 165, peso_inicial_kg: 60 };
  useBayGymStore.setState({
    userProfile: profile as NonNullable<typeof base.userProfile>,
    todayIso: date, todayMeals: [meal], allMealLogs: [meal], todayCardioLogs: [cardio],
    allCardioLogs: [cardio], recentCheckins: []
  });
  render(<><EnergyToday/><MetricsTab/></>);
  const today = screen.getByLabelText('Calorias de hoje');
  expect(today).toHaveTextContent('-1.065 calorias');
  expect(today).toHaveTextContent('Gasto basal 1.345');
  expect(today).toHaveTextContent('Atividades 150');
  const history = screen.getByLabelText('Histórico de calorias');
  expect(history).toHaveTextContent('Gastas 1.495');
  expect(history).toHaveTextContent('-1.065 calorias');
});

it('shows Sem gasto basal instead of inflated balance when height/age/sex are missing', () => {
  useBayGymStore.setState({
    userProfile: { idade: 25, sexo: 'outro', altura_cm: null, peso_inicial_kg: 60 } as NonNullable<typeof base.userProfile>,
    todayIso: date,
    todayMeals: [meal],
    allMealLogs: [meal],
    todayCardioLogs: [cardio],
    allCardioLogs: [cardio],
    recentCheckins: [],
  });
  render(<><EnergyToday/><MetricsTab/></>);
  expect(screen.getByLabelText('Calorias de hoje')).toHaveTextContent('Sem gasto basal');
  expect(screen.getByLabelText('Calorias de hoje')).not.toHaveTextContent('280 calorias');
  expect(screen.getByLabelText('Histórico de calorias')).toHaveTextContent('Sem gasto basal');
  expect(screen.getByLabelText('Histórico de calorias')).not.toHaveTextContent('280 calorias');
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { ActiveExerciseRunner } from '@/components/tabs/ActiveExerciseRunner';
import { CardioTab } from '@/components/tabs/CardioTab';
import { WebHyproRepository } from '@/core/storage';
import type { ResolvedExercise } from '@/core/engine/planResolver';
import type { ExerciseExecutionLog } from '@/core/types/logs';
import {
  setBayGymRepositoryForTesting,
  useBayGymStore,
} from '@/state/useBayGymStore';

const dumbbellExercise: ResolvedExercise = {
  exercicio_id: 'elevacao_lateral_halter',
  ordem: 1,
  nome: 'Elevação Lateral com Halteres',
  grupo_primario: 'deltoides',
  grupos_sinergistas: [],
  padrao_movimento: 'abducao_ombro',
  carga_axial: 'baixa',
  equipamento: 'halteres',
  possui_modelo_3d: true,
  series_aquecimento_sugeridas: [{ pct_carga_trabalho: 50, reps: '10', descanso_seg: 60 }],
  series_validas_base: 3,
  reps_alvo_min: 10,
  reps_alvo_max: 15,
  rir_alvo_min: 1,
  rir_alvo_max: 2,
  descanso_alvo_seg: 90,
  tipo_serie_padrao: 'trabalho',
  series_alvo: 3,
  delta_semanal: 0,
  aquecimento_resolvido: [
    { pct_carga_trabalho: 50, reps: '10', descanso_seg: 60, carga_sugerida_kg: null },
  ],
  ultima_carga_kg: null,
  isDisabled: false,
};

const dumbbellExecution: ExerciseExecutionLog = {
  id: 'exec-lat-1',
  session_id: 'ws-lat-1',
  exercicio_id: 'elevacao_lateral_halter',
  substituted_exercicio_id: null,
  substitution_reason: null,
  ordem_prescrita: 1,
  ordem_executada: 1,
  concluido_direto: false,
  prescribed_sets: 3,
  prescribed_reps_min: 10,
  prescribed_reps_max: 15,
  prescribed_rir_min: 1,
  prescribed_rir_max: 2,
  prescribed_rest_seg: 90,
};

let repo: WebHyproRepository;

describe('GymBay 3.25 — UI bugfixes (ActiveExerciseRunner & CardioTab)', () => {
  beforeEach(async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    repo = new WebHyproRepository({ forceMemory: true });
    setBayGymRepositoryForTesting(repo);
    await useBayGymStore.getState().init();
  });

  afterEach(() => {
    cleanup();
    setBayGymRepositoryForTesting(null);
    vi.restoreAllMocks();
  });

  it('shows "Definir" instead of hardcoded 20 kg when there is no history, explains Double Progression, and shows +2 reps dumbbell tip', () => {
    useBayGymStore.setState({
      lastWorkingLoads: {},
      setLogs: [],
      workoutSessions: [],
      exerciseExecutions: [],
      activeTimer: null,
      activeWorkoutSession: null,
      painAdvisories: {},
    });

    render(
      <ActiveExerciseRunner
        execution={dumbbellExecution}
        prescribed={dumbbellExercise}
        incluirCalibracaoRir={false}
        onClose={() => {}}
      />
    );

    // Select first working set (slot 2, after warmup 1)
    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));

    expect(screen.getByText('Definir')).toBeInTheDocument();
    expect(screen.queryByText(/20 quilos/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Progressão dupla/i)).toBeInTheDocument();
    expect(screen.getByText(/\+2 repetições/i)).toBeInTheDocument();
    expect(screen.getByText(/17 reps/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));
    const loadInput = screen.getByLabelText(/Carga em quilogramas/i) as HTMLInputElement;
    expect(loadInput.value).toBe('0');
  });

  it('allows logging retroactive manual cardio on a previous day without altering today or breaking active streak', async () => {
    await repo.saveGamificationState({
      id: 'default',
      total_xp: 100,
      level: 1,
      current_streak_days: 5,
      longest_streak_days: 5,
      badges: [],
      last_active_date: '2027-01-12',
    });
    useBayGymStore.setState({
      todayIso: '2027-01-12',
      todayCardioLogs: [],
      allCardioLogs: [],
      gamification: {
        id: 'default',
        total_xp: 100,
        level: 1,
        current_streak_days: 5,
        longest_streak_days: 5,
        badges: [],
        last_active_date: '2027-01-12',
      },
      gamificationEvents: [],
    });

    render(<CardioTab />);

    const dateInput = screen.getByLabelText(/Escolher data/i) as HTMLInputElement;
    expect(dateInput.max).toBe('2027-01-12');

    fireEvent.click(screen.getByRole('button', { name: 'Dia anterior' }));
    expect(screen.queryByRole('button', { name: /Iniciar cardio/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar sem cronômetro/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Registrar sem cronômetro/i }));
    fireEvent.change(screen.getByLabelText(/Duração em minutos/i), { target: { value: '25' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar cardio' }));
    });

    await waitFor(() => {
      const saved = useBayGymStore
        .getState()
        .allCardioLogs.filter((c) => c.date.slice(0, 10) === '2027-01-11');
      expect(saved).toHaveLength(1);
    });
    expect(useBayGymStore.getState().todayCardioLogs).toHaveLength(0);
    expect(useBayGymStore.getState().gamification.current_streak_days).toBe(5);
    expect(useBayGymStore.getState().gamification.last_active_date).toBe('2027-01-12');
    const cardioEvent = useBayGymStore
      .getState()
      .gamificationEvents.find((e) => e.category === 'cardio');
    expect(cardioEvent?.date).toBe('2027-01-11');
  });

  it('captures optional distance when saving a timed cardio session', async () => {
    render(<CardioTab />);

    // First timed session WITH distance
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar cardio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar cardio extra' }));
    await waitFor(() => expect(useBayGymStore.getState().activeTimer?.kind).toBe('cardio'));

    const distInput = screen.getByLabelText(/Distância em quilômetros \(opcional\)/i);
    fireEvent.change(distInput, { target: { value: '3,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concluir e Salvar' }));

    await waitFor(() => expect(useBayGymStore.getState().todayCardioLogs).toHaveLength(1));
    expect(useBayGymStore.getState().todayCardioLogs[0]).toMatchObject({
      origem_registro: 'cronometro',
      distancia_km: 3.5,
    });

    // Second timed session WITHOUT distance -> null
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar cardio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar cardio extra' }));
    await waitFor(() => expect(useBayGymStore.getState().activeTimer?.kind).toBe('cardio'));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir e Salvar' }));

    await waitFor(() => expect(useBayGymStore.getState().todayCardioLogs).toHaveLength(2));
    expect(useBayGymStore.getState().todayCardioLogs[1]).toMatchObject({
      origem_registro: 'cronometro',
      distancia_km: null,
    });
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MetricsTab } from '@/components/tabs/MetricsTab';
import { keys } from '@/core/storage/profileSettings';
import { useBayGymStore } from '@/state/useBayGymStore';
import type { ExerciseExecutionLog, SetLog, WorkoutSessionLog } from '@/core/types/logs';

let initialState: ReturnType<typeof useBayGymStore.getState>;

beforeEach(() => {
  initialState = useBayGymStore.getState();
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(keys.showCalories);
  useBayGymStore.setState(initialState, true);
});

describe('GymBay 3.29 — Fadiga Muscular e Detalhes do Treino', () => {
  it('renders 7/14/28 period selector, clinical MuscleFatigueCard with details modal, and WorkoutDetailsSection honoring showCalories', () => {
    localStorage.setItem(keys.showCalories, 'true');
    const sessions: WorkoutSessionLog[] = [
      {
        id: 'ws-1',
        date: '2027-01-10',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-10T10:00:00Z',
        finished_at: '2027-01-10T11:05:00Z',
        tempo_total_treino_min: 65,
        override_type_applied: null,
        status: 'completed',
      },
    ];
    const execs: ExerciseExecutionLog[] = [
      {
        id: 'e1',
        session_id: 'ws-1',
        exercicio_id: 'supino_reto_barra',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 1,
        ordem_executada: 1,
        concluido_direto: false,
        prescribed_sets: 4,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 120,
      },
    ];
    const sets: SetLog[] = [
      {
        id: 's1',
        exercise_execution_id: 'e1',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 80,
        reps_feitas: 10,
        rir_real: 1,
        amplitude_rom: 'completa',
        fadiga_alta_serie: true,
        dor_0_10: 0,
        red_flags: [],
        tempo_execucao_serie_seg: 40,
        descanso_real_seg: 120,
        started_at: '2027-01-10T10:05:00Z',
        finished_at: '2027-01-10T10:05:40Z',
      },
      {
        id: 's2',
        exercise_execution_id: 'e1',
        set_index: 2,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 80,
        reps_feitas: 10,
        rir_real: 1,
        amplitude_rom: 'completa',
        fadiga_alta_serie: true,
        dor_0_10: 0,
        red_flags: [],
        tempo_execucao_serie_seg: 42,
        descanso_real_seg: 120,
        started_at: '2027-01-10T10:07:40Z',
        finished_at: '2027-01-10T10:08:22Z',
      },
    ];

    useBayGymStore.setState({
      todayIso: '2027-01-10',
      userProfile: {
        id: 'default',
        nome: 'Atleta',
        idade: 28,
        sexo: 'masculino',
        altura_cm: 178,
        peso_inicial_kg: 80,
        gordura_corporal_estimada_pct: null,
        nivel_experiencia: 'intermediario',
        objetivo_principal: 'hipertrofia',
        meta_objetivo: null,
        disponibilidade_dias_semana_lista: ['segunda', 'terca', 'quinta', 'sexta'],
        duracao_sessao_min: { min: 45, max: 60 },
        duracao_por_dia_min: null,
        janela_horario_preferencial: 'manha',
        equipamentos: 'barra, halteres',
        restricoes_movimento: [],
        preferencias_rotina: '',
        usa_creatina: true,
        data_inicio_creatina: null,
        intervalo_revisao_dias: 20,
        modelo_agente_protocolo: 'gemini-4-neon',
        modelo_assistente_rapido: 'gemini-helium',
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
      },
      workoutSessions: sessions,
      exerciseExecutions: execs,
      setLogs: sets,
      allCardioLogs: [],
      allHydrationLogs: [],
      recentSleepLogs: [],
      recentCheckins: [],
    });

    const view = render(<MetricsTab />);

    // 7 / 14 / 28 period selector
    expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');
    const btn14 = screen.getByRole('button', { name: '14 dias' });
    fireEvent.click(btn14);
    expect(btn14).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '28 dias' })).toBeInTheDocument();

    // Muscle Fatigue card + clinical studio + 4-state legend
    const detailsRegion = screen.getByRole('region', { name: 'Detalhes do seu treino' });
    expect(within(detailsRegion).getByText('Fadiga muscular')).toBeInTheDocument();
    expect(within(detailsRegion).getByLabelText('Mapa clínico de fadiga muscular')).toBeInTheDocument();
    const legend = within(within(detailsRegion).getByLabelText('Legenda de fadiga muscular'));
    expect(legend.getByText('Enfraquecido')).toBeInTheDocument();
    expect(legend.getByText('Recuperado')).toBeInTheDocument();
    expect(legend.getByText('Em recuperação')).toBeInTheDocument();
    expect(legend.getByText('Fadigado')).toBeInTheDocument();

    // Open Ver detalhes modal
    fireEvent.click(within(detailsRegion).getByRole('button', { name: /Ver detalhes/i }));
    expect(screen.getByText('Detalhes da fadiga muscular')).toBeInTheDocument();
    expect(screen.getAllByText(/Referência semanal: MEV/i)).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes de fadiga muscular' }));

    // Workout details cards: Tempo HH:MM:SS, Calorias, Exercícios, Séries/Reps/Carga, Regiões mais treinadas
    expect(within(detailsRegion).getByText('01:05:00')).toBeInTheDocument();
    expect(within(detailsRegion).getByText('Calorias de treino')).toBeInTheDocument();
    expect(within(detailsRegion).getByText('1.600')).toBeInTheDocument();
    expect(within(detailsRegion).getByText('Regiões mais treinadas')).toBeInTheDocument();
    expect(within(detailsRegion).getByLabelText('Mapa clínico das regiões mais treinadas')).toBeInTheDocument();
    expect(within(detailsRegion).getByText(/Peitoral · 2 séries/i)).toBeInTheDocument();

    view.unmount();

    // When showCalories is false, Calorias de treino card is hidden
    localStorage.setItem(keys.showCalories, 'false');
    render(<MetricsTab />);
    expect(screen.queryByText('Calorias de treino')).toBeNull();
    expect(screen.getByText('Tempo de treino')).toBeInTheDocument();
  });
});

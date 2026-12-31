import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ActiveExerciseRunner } from '@/components/tabs/ActiveExerciseRunner';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import { createDefaultGamificationState, WebHyproRepository } from '@/core/storage';
import type { ExerciseExecutionLog, SetLog } from '@/core/types/logs';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

function setupRunner(opts?: { withHistory?: boolean; substitutedId?: string | null }) {
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  const plan = createValidSamplePlan();
  const day = resolveDailyPlan(plan, '2027-01-11');
  const prescribed = day.session!.exercicios[0];
  const execution: ExerciseExecutionLog = {
    id: 'exec-319',
    session_id: 'ws-319',
    exercicio_id: prescribed.exercicio_id,
    substituted_exercicio_id: opts?.substitutedId ?? null,
    substitution_reason: opts?.substitutedId ? 'Equipamento ocupado' : null,
    ordem_prescrita: 1,
    ordem_executada: 1,
    concluido_direto: false,
    prescribed_sets: prescribed.series_alvo,
    prescribed_reps_min: prescribed.reps_alvo_min,
    prescribed_reps_max: prescribed.reps_alvo_max,
    prescribed_rir_min: prescribed.rir_alvo_min,
    prescribed_rir_max: prescribed.rir_alvo_max,
    prescribed_rest_seg: prescribed.descanso_alvo_seg,
  };
  const historyExecs: ExerciseExecutionLog[] = [];
  const historySets: SetLog[] = [];
  if (opts?.withHistory) {
    historyExecs.push({
      ...execution,
      id: 'exec-prev',
      session_id: 'ws-prev',
    });
    for (let i = 1; i <= prescribed.series_alvo; i += 1) {
      historySets.push({
        id: `set-prev-${i}`,
        exercise_execution_id: 'exec-prev',
        set_index: i,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 30,
        reps_feitas: prescribed.reps_alvo_max,
        rir_real: prescribed.rir_alvo_min,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: null,
        red_flags: [],
        started_at: '2027-01-04T10:00:00.000Z',
        finished_at: '2027-01-04T10:00:35.000Z',
        tempo_execucao_serie_seg: 35,
        descanso_real_seg: 120,
      });
    }
  }
  useBayGymStore.setState({
    initialized: true,
    activePlan: plan,
    resolvedDay: day,
    todayIso: '2027-01-11',
    activeWorkoutSession: {
      id: 'ws-319',
      date: '2027-01-11',
      plan_version: plan.versao,
      sessao_id: day.session!.sessao_id,
      status: 'in_progress',
      started_at: '2027-01-11T10:00:00.000Z',
      finished_at: null,
      tempo_total_treino_min: null,
      override_type_applied: null,
    },
    workoutSessions: opts?.withHistory
      ? [
          {
            id: 'ws-prev',
            date: '2027-01-04',
            plan_version: plan.versao,
            sessao_id: day.session!.sessao_id,
            status: 'completed',
            started_at: '2027-01-04T10:00:00.000Z',
            finished_at: '2027-01-04T10:40:00.000Z',
            tempo_total_treino_min: 40,
            override_type_applied: null,
          },
        ]
      : [],
    exerciseExecutions: [execution, ...historyExecs],
    setLogs: historySets,
    activeTimer: null,
    painAdvisories: {},
    lastWorkingLoads: { [prescribed.exercicio_id]: 30 },
    gamification: createDefaultGamificationState(),
  });
  return { execution, prescribed, plan, repo };
}

describe('GymBay 3.19 Séries (C1–C8)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setBayGymRepositoryForTesting(null);
  });

  it('C1/C2: renders compact header with current set and avoids duplicating warmup/rest text', () => {
    const { execution, prescribed } = setupRunner();
    const { container } = render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );
    const header = container.querySelector('.runner-header')!;
    expect(header).toBeTruthy();
    expect(within(header as HTMLElement).getByText('Aquecimento 1 (50%)')).toBeInTheDocument();
    // Descanso should appear once (inside the active set stage, not repeated in header)
    expect(screen.getAllByText(/Descanso/i).length).toBe(1);
  });

  it('C3/C4/C5/C6/C7: emphasizes primary inputs, sticky save bar, optional details separate from pain, 1-tap chips with clear, independent note, and forecast without mutating plan', async () => {
    const { execution, prescribed, plan } = setupRunner({ withHistory: true });
    const originalLoad = JSON.stringify(plan);
    const { container } = render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));

    // C3 & C4
    const primary = container.querySelector('.runner-primary-inputs')!;
    expect(within(primary as HTMLElement).getByLabelText('Carga em quilogramas')).toBeInTheDocument();
    expect(within(primary as HTMLElement).getByLabelText(/Repetições feitas/i)).toBeInTheDocument();
    const saveBar = container.querySelector('.runner-save-bar')!;
    expect(within(saveBar as HTMLElement).getByRole('button', { name: /Salvar Série 1/i })).toBeInTheDocument();

    // C5: optional details grouped; pain button outside
    const optional = container.querySelector('.runner-optional-details')!;
    expect(within(optional as HTMLElement).getByRole('group', { name: 'Amplitude de movimento' })).toBeInTheDocument();
    expect(within(optional as HTMLElement).getByLabelText('Senti muita fadiga nesta série')).toBeInTheDocument();
    const painBtn = screen.getByRole('button', { name: /Sentiu algum desconforto/i });
    expect(optional.contains(painBtn)).toBe(false);

    // C6: 1-tap rating chips + toggle/clear + independent free-text note
    const ratingGroup = within(screen.getByRole('group', { name: 'Observação padrão' }));
    const hardChip = ratingGroup.getByRole('button', { name: /Difícil/i });
    fireEvent.click(hardChip);
    expect(hardChip).toHaveAttribute('aria-pressed', 'true');
    const note = screen.getByLabelText('Observação personalizada') as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: 'Execução estável' } });
    fireEvent.click(screen.getByRole('button', { name: /^Limpar$/i }));
    expect(hardChip).toHaveAttribute('aria-pressed', 'false');
    expect(note.value).toBe('Execução estável');

    // Toggle select again then tap active chip to clear
    fireEvent.click(hardChip);
    expect(hardChip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(hardChip);
    expect(hardChip).toHaveAttribute('aria-pressed', 'false');

    // C7: forecast integrated & does not mutate plan targets
    expect(container.querySelector('.runner-forecast')).toBeTruthy();
    expect(JSON.stringify(useBayGymStore.getState().activePlan)).toBe(originalLoad);
  });

  it('C8: enables reversible focus mode while executing set with clear exit and direct end-exercise access', async () => {
    const { execution, prescribed } = setupRunner();
    const { container } = render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Iniciar série/i }));
    });
    expect(await screen.findByRole('button', { name: /Finalizar série e iniciar descanso/i })).toBeInTheDocument();
    expect(container.querySelector('.exercise-runner')).toHaveAttribute('data-focus-mode', 'true');
    expect(container.querySelector('.runner-header')).toBeNull();
    expect(screen.getByRole('button', { name: /Encerrar exercício/i })).toBeInTheDocument();

    // Exit focus mode cleanly
    fireEvent.click(screen.getByRole('button', { name: /Sair da concentração/i }));
    expect(container.querySelector('.exercise-runner')).not.toHaveAttribute('data-focus-mode', 'true');
    expect(container.querySelector('.runner-header')).not.toBeNull();

    // Re-enter focus mode
    fireEvent.click(screen.getByRole('button', { name: /Modo concentração/i }));
    expect(container.querySelector('.exercise-runner')).toHaveAttribute('data-focus-mode', 'true');

    // Immediate rest starts on finishing set
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Finalizar série e iniciar descanso/i }));
    });
    expect(useBayGymStore.getState().activeTimer?.kind).toBe('workout_rest');
  });

  it('preserves substitution label, extra set creation and single save under double submit', async () => {
    const { execution, prescribed } = setupRunner({ substitutedId: 'supino_inclinado_halteres' });
    const logSpy = vi.spyOn(useBayGymStore.getState(), 'logSet');
    render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );
    expect(screen.getByText(/Troca de hoje no lugar de/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Série extra/i }));
    expect(screen.getByRole('heading', { name: /Série extra 1/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));
    const saveBtn = screen.getByRole('button', { name: /Salvar Série extra 1/i });
    await act(async () => {
      fireEvent.click(saveBtn);
      fireEvent.click(saveBtn);
    });
    expect(logSpy).toHaveBeenCalledTimes(1);
  });

  it('resumes active workout_set timer in focus mode and workout_rest timer in logging phase', () => {
    const { execution, prescribed } = setupRunner();
    const setIndex = prescribed.aquecimento_resolvido.length + 1;
    const nowIso = new Date().toISOString();

    useBayGymStore.setState({
      activeTimer: {
        kind: 'workout_set',
        ref_id: `${execution.id}:${setIndex}`,
        started_at: nowIso,
        target_sec: 45,
        paused_at: null,
        accumulated_paused_ms: 0,
      },
    });
    const first = render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );
    expect(first.container.querySelector('.exercise-runner')).toHaveAttribute('data-focus-mode', 'true');
    expect(screen.getByRole('button', { name: /Finalizar série e iniciar descanso/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Encerrar exercício/i })).toBeInTheDocument();
    first.unmount();

    useBayGymStore.setState({
      activeTimer: {
        kind: 'workout_rest',
        ref_id: `${execution.id}:${setIndex}`,
        started_at: nowIso,
        target_sec: 90,
        paused_at: null,
        accumulated_paused_ms: 0,
      },
    });
    render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );
    expect(screen.getByText(/Descanso em andamento/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Carga em quilogramas')).toBeInTheDocument();
  });

  it('C5/C6/C7: applies forecast without mutating plan, clears rating on re-edit, keeps pain accessible when details are collapsed, and hides forecast on pain', async () => {
    const { execution, prescribed, repo } = setupRunner({ withHistory: true });
    const planSnapshot = JSON.stringify(useBayGymStore.getState().activePlan);
    render(
      <ActiveExerciseRunner execution={execution} prescribed={prescribed} incluirCalibracaoRir={false} onClose={() => {}} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));

    // C7: Apply forecast optionally
    const applyForecastBtn = screen.getByRole('button', { name: /Usar previsão de 30 kg/i });
    fireEvent.click(applyForecastBtn);
    expect(screen.getByLabelText('Carga em quilogramas')).toHaveValue(30);
    expect(JSON.stringify(useBayGymStore.getState().activePlan)).toBe(planSnapshot);

    // Save with rating set to dificil
    const ratingGroup = within(screen.getByRole('group', { name: 'Observação padrão' }));
    fireEvent.click(ratingGroup.getByRole('button', { name: /Difícil/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar Série 1/i }));
    });
    const firstSaved = (await repo.getAllSetLogs()).find((s) => s.exercise_execution_id === execution.id);
    expect(firstSaved?.carga_kg).toBe(30);
    expect(firstSaved?.observacao_padrao).toBe('dificil');

    // Re-open Série 1, collapse optional details, verify pain stays reachable, clear rating, and save
    fireEvent.click(screen.getByRole('button', { name: /Série 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar série sem cronômetro/i }));
    const optionalDetails = document.querySelector('.runner-optional-details') as HTMLDetailsElement;
    optionalDetails.open = false;
    fireEvent.click(screen.getByRole('button', { name: /Sentiu algum desconforto/i }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    // Forecast is suppressed when pain score is entered
    expect(document.querySelector('.runner-forecast')).toBeNull();

    // Clear saved rating and re-save
    optionalDetails.open = true;
    fireEvent.click(screen.getByRole('button', { name: /^Limpar$/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar Série 1/i }));
    });
    const updated = (await repo.getAllSetLogs()).find((s) => s.exercise_execution_id === execution.id);
    expect(updated?.observacao_padrao).toBeUndefined();
    expect(updated?.dor_0_10).toBe(5);
  });
});

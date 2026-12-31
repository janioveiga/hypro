import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import {
  setBayGymRepositoryForTesting,
  useBayGymStore,
} from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { openTestDatabase } from '../storage/sqliteHarness';

const state = useBayGymStore.getState;
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setBayGymRepositoryForTesting(null);
});
async function click(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}
it('uses distinct prescriptions, persists real results, reloads and restores the set types and target snapshots', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-11T14:00:00Z'));
  const db = openTestDatabase(':memory:');
  try {
    setBayGymRepositoryForTesting(db.repo);
    const plan = createValidSamplePlan();
    const ex =
      plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0]
        .exercicios[0];
    ex.series_aquecimento_sugeridas = [
      { pct_carga_trabalho: 60, reps: '6', descanso_seg: 60 },
    ];
    ex.series_personalizadas = [
      {
        tipo_serie: 'trabalho',
        reps_alvo: 8,
        rir_alvo: 2,
        carga_alvo_kg: 30,
        descanso_seg: 120,
      },
      {
        tipo_serie: 'drop_set',
        reps_alvo: 15,
        rir_alvo: 1,
        carga_alvo_kg: 18,
        descanso_seg: 75,
      },
      {
        tipo_serie: 'ate_falha',
        reps_alvo: 9,
        rir_alvo: 0,
        carga_alvo_kg: null,
        descanso_seg: 91,
      },
    ];
    await state().importPlanJsonOrBackup(JSON.stringify(plan));
    await state().ensureActiveWorkoutSession('seg_upper_a');
    state().openExerciseRunner(state().exerciseExecutions[0].id);
    render(<WorkoutTab />);
    expect(screen.getByText('18 quilos')).toBeInTheDocument();
    await click(/^Série 2 · Drop set/);
    expect(screen.getByText('75 segundos')).toBeInTheDocument();
    await click('Iniciar série');
    vi.setSystemTime(new Date('2027-01-11T14:00:25Z'));
    await click('Finalizar série e iniciar descanso');
    expect(state().activeTimer?.target_sec).toBe(75);
    const ratingGroup = screen.getByRole('group', { name: 'Observação padrão' });
    fireEvent.click(within(ratingGroup).getByRole('button', { name: /Difícil/i }));
    fireEvent.change(screen.getByLabelText('Observação personalizada'), {target:{value:'Ajustei o banco'}});
    await click(/^Salvar Série 2/);
    expect(state().setLogs[0]).toMatchObject({
      tipo_serie: 'drop_set',
      carga_kg: 18,
      reps_feitas: 15,
      rir_real: 1,
      meta_individual: ex.series_personalizadas[1],
      observacao_padrao:'dificil',
      observacao_personalizada:'Ajustei o banco',
    });
    await click(/^Série 3 · Até a falha/);
    await click('Registrar série sem cronômetro');
    await click(/^Salvar Série 3/);
    cleanup();
    vi.setSystemTime(new Date('2027-01-11T14:42:00Z'));
    await state().finishWorkoutSession();
    await state().init();
    expect(state().workoutSessions[0].tempo_total_treino_min).toBe(42);
    expect(state().setLogs).toHaveLength(2);
    const file = JSON.parse(await exportBackupJson(db.repo));
    expect(
      file.dicionario.campos['data.set_logs[].meta_individual.carga_alvo_kg'],
    ).toMatchObject({ tipo: 'number', unidade: 'kg' });
    expect(file.data.set_logs.find((s:{tipo_serie:string})=>s.tipo_serie==='ate_falha')).toMatchObject({
      observacao_padrao:null, observacao_personalizada:null,
    });
    expect(file.dicionario.campos['data.set_logs[].observacao_padrao'].tipo).toBe('string');
    const dest = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(dest, JSON.stringify(file));
    expect(await dest.getWorkoutSessions()).toEqual(await db.repo.getWorkoutSessions());
    expect(await dest.getAllSetLogs()).toEqual(await db.repo.getAllSetLogs());
    expect(await dest.getLastWorkingLoadsByExercise()).toEqual({});
  } finally {
    db.close();
  }
});

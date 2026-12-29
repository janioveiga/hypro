import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Welcome } from '@/components/onboarding/Welcome';
import { SeasonRecapModal } from '@/components/review/SeasonRecapModal';
import { planDiff } from '@/core/engine/planDiff';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/components/avatar/Baymax3DCompanion', () => ({ Baymax3DCompanion: () => null }));

let repo: WebHyproRepository;
const state = useBayGymStore.getState;
beforeEach(async () => {
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({ reviewOpen: false, pendingPlanProposal: null });
  await state().init();
});
afterEach(() => {
  cleanup();
  state().discardPendingPlanProposal();
  setBayGymRepositoryForTesting(null);
});

function selectFile(raw: string) {
  fireEvent.change(screen.getByLabelText('Selecionar arquivo JSON para importar'), {
    target: { files: [{ text: async () => raw }] },
  });
}

it('previews the local version and saves the original file only after confirmation', async () => {
  const raw = JSON.stringify({ ...createValidSamplePlan(), versao: 17 });
  render(<Welcome choose={vi.fn()} demo={vi.fn()} />);
  selectFile(raw);
  const dialog = await screen.findByRole('dialog', { name: 'Confira o plano antes de importar' });
  expect(within(dialog).getByText(/Versão 1$/)).toBeVisible();
  expect(await repo.getUserProfile()).toBeNull();
  expect(await repo.getPlanVersions()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await repo.getPlanVersions()).toHaveLength(0);
  expect(await repo.getUserProfile()).toBeNull();
  selectFile(raw);
  fireEvent.click(await screen.findByRole('button', { name: 'Aplicar plano' }));
  await waitFor(() => expect(state().activePlan?.versao).toBe(1));
  expect(await repo.getPlanVersions()).toMatchObject([{ original_json: raw, is_active: true }]);
});

it('refuses to confirm if an exercise was disabled after preview', async () => {
  render(<Welcome choose={vi.fn()} demo={vi.fn()} />);
  selectFile(JSON.stringify(createValidSamplePlan()));
  const apply = await screen.findByRole('button', { name: 'Aplicar plano' });
  await act(async () => state().toggleExerciseDisabled('supino_inclinado_halter', true));
  fireEvent.click(apply);
  expect(await screen.findByRole('alert')).toHaveTextContent(/dados do plano mudaram/);
  expect(await repo.getPlanVersions()).toHaveLength(0);
});

it('does not offer confirmation for an invalid protocol', async () => {
  render(<Welcome choose={vi.fn()} demo={vi.fn()} />);
  selectFile('{}');
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Aplicar plano' })).toBeNull();
  expect(await repo.getPlanVersions()).toHaveLength(0);
});

it('calculates the actual changes even when the author claims nothing changed', async () => {
  const plan = createValidSamplePlan();
  await state().importPlanJsonOrBackup(JSON.stringify(plan));
  plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].descanso_alvo_seg = 180;
  state().previewManualPlan(JSON.stringify({ plano_ativo: plan, resumo_diferencas_markdown: 'Nada mudou.' }));
  render(<SeasonRecapModal />);
  fireEvent.click(screen.getByText(/Ver todas as alterações/));
  const changes = within(screen.getByRole('list', { name: 'Alterações no plano' }));
  expect(changes.getByText(/Treino 1 › Exercício 1 › Descanso previsto em segundos/)).toBeVisible();
  expect(changes.getByText('Antes · 150')).toBeVisible();
  expect(changes.getByText('Depois · 180')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Manter a versão 1 por enquanto' }));
  expect(await repo.getPlanVersions()).toHaveLength(1);
  expect(state().activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].descanso_alvo_seg).toBe(150);
});

it('distinguishes null, zero, false, missing values and reordering in individual prescriptions', () => {
  const plan = createValidSamplePlan();
  const first = plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0];
  first.series_personalizadas = [
    { tipo_serie: 'trabalho', reps_alvo: 8, carga_alvo_kg: null, rir_alvo: 2, descanso_seg: 60 },
    { tipo_serie: 'trabalho', reps_alvo: 12, carga_alvo_kg: 0, rir_alvo: 2, descanso_seg: 60 },
  ];
  delete first.permite_serie_calibracao;
  const next = structuredClone(plan);
  const changed = next.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0];
  changed.series_personalizadas!.reverse();
  changed.permite_serie_calibracao = false;
  const differences = planDiff(plan, next);
  expect(differences).toHaveLength(5);
  expect(differences).toEqual(expect.arrayContaining([
    expect.objectContaining({ before: null, after: 0 }),
    expect.objectContaining({ before: 0, after: null }),
    expect.objectContaining({ before: undefined, after: false }),
  ]));
  expect(planDiff(plan, structuredClone(plan))).toHaveLength(0);
});

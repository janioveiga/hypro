import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/components/avatar/Baymax3DCompanion', () => ({ Baymax3DCompanion: () => null }));
let repo: WebHyproRepository;
const state = useBayGymStore.getState;

beforeEach(async () => {
  repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({ activeTab: 'treino', reviewOpen: false, pendingPlanProposal: null });
  await state().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
  await state().addHydration(300, 'copos');
});

afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
  vi.restoreAllMocks();
});

it('keeps tips local and applies a reviewed plan only after confirmation, preserving records', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  useBayGymStore.setState({ hasAiKey: true });
  render(<App />);
  fireEvent.click(screen.getByRole('button', {name:/GymBay.*Nível/}));
  fireEvent.click(screen.getByRole('button', { name: 'Pedir uma dica ao Baymax' }));
  expect(await repo.getAvatarInsights(10)).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Protocolo' }));
  await screen.findByRole('button', { name: 'Exportar todos os dados' });
  const next = { ...createValidSamplePlan(), versao: 2 };
  fireEvent.change(screen.getByLabelText('Importar plano atualizado'), {
    target: { files: [{ text: async () => JSON.stringify({ plano_ativo: next }) }] },
  });
  const confirm = await screen.findByRole('button', { name: 'Aplicar versão 2' });
  expect(state().activePlan?.versao).toBe(1);
  expect(state().pendingPlanProposal?.summaryDiffMarkdown).toBe('');
  fireEvent.click(confirm);
  await waitFor(() => expect(state().activePlan?.versao).toBe(2));
  expect(await repo.getPlanVersions()).toHaveLength(2);
  expect((await repo.getHydrationLogs())[0].agua_ml).toBe(300);
  expect(network).not.toHaveBeenCalled();
});

it('rejects backups, stale versions, blocked exercises and unfounded calorie changes', async () => {
  const next = { ...createValidSamplePlan(), versao: 2 };
  const stage = (value: unknown) => state().previewManualPlan(JSON.stringify(value));
  expect(() => stage(JSON.parse('{}'))).toThrow();
  expect(() => stage({ backup_version: '1.0.0', data: {} })).toThrow();
  expect(() => stage({ ...next, versao: 1 })).toThrow();
  const altered = structuredClone(next);
  altered.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal++;
  expect(() => stage(altered)).toThrow(/calorias/i);
  await state().toggleExerciseDisabled('supino_inclinado_halter', true);
  expect(() => stage(next)).toThrow();
  expect(state().activePlan?.versao).toBe(1);
  expect(await repo.getPlanVersions()).toHaveLength(1);
});

it('checks for exercises disabled between preview and approval', async () => {
  state().previewManualPlan(JSON.stringify({ ...createValidSamplePlan(), versao: 2 }));
  await state().toggleExerciseDisabled('supino_inclinado_halter', true);
  await expect(state().installPendingPlanProposal()).rejects.toThrow(/desativado/);
  expect(await repo.getPlanVersions()).toHaveLength(1);
});

it('keeps an existing schedule, changes it immediately, and persists an empty interval across review and backup', async () => {
  expect(state().activePlan?.intervalo_revisao_dias).toBe(20);
  const versions = state().planVersions.length;
  await state().updateUserProfile({intervalo_revisao_dias: 35});
  const expected = new Date(state().todayIso + 'T12:00:00Z');
  expected.setUTCDate(expected.getUTCDate() + 35);
  await state().init();
  expect(state().activePlan?.data_proxima_revisao).toBe(expected.toISOString().slice(0, 10));
  expect(state().planVersions).toHaveLength(versions);
  await state().updateUserProfile({intervalo_revisao_dias: null});
  await state().init();
  expect(state().reviewDue).toBe(false);
  expect(state().activePlan?.data_proxima_revisao).toBeNull();
  expect((await repo.getActivePlanVersion())?.next_review_date).toBeNull();
  const backup = await state().exportBackup();
  await state().importBackup(backup, 'replace');
  expect(state().userProfile?.intervalo_revisao_dias).toBeNull();
  state().previewManualPlan(JSON.stringify({ ...createValidSamplePlan(), versao: 2 }));
  expect(state().pendingPlanProposal?.proposedPlan.data_proxima_revisao).toBeNull();
  await state().installPendingPlanProposal();
  expect(state().activePlan?.intervalo_revisao_dias).toBeNull();
  expect((await repo.getHydrationLogs())[0].agua_ml).toBe(300);
});

it.each(['Exportar para o agente','Exportar todos os dados','Exportar últimos 20 dias'])('requires confirmation of the exact file shown for %s', async action=>{
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  const files = await import('@/core/storage/saveJsonFile');
  const download = vi.spyOn(files,'saveJsonFile').mockResolvedValue(undefined);
  render(<App/>);
  const click = async (name:string)=>fireEvent.click(await screen.findByRole('button',{name}));
  await click('Protocolo');
  await click(action);
  await screen.findByText(/1 registro\b/);
  expect(download).not.toHaveBeenCalled();
  await click('Cancelar');
  await waitFor(()=>expect(screen.queryByRole('button',{name:'Confirmar exportação'})).toBeNull());
  expect(download).not.toHaveBeenCalled();
  await click(action);
  const confirm=await screen.findByRole('button',{name:'Confirmar exportação'});
  await repo.saveHydrationLog({id:'new',agua_ml:200,modo_registro:'copos',date:state().todayIso,logged_at:new Date().toISOString()});
  fireEvent.click(confirm);
  await waitFor(()=>expect(download).toHaveBeenCalledTimes(1));
  const json=JSON.parse(download.mock.calls[0][1]);
  expect((json.dados_completos??json.data).hydration_logs).toHaveLength(1);
  if(json.dados_completos) expect(json.dados_completos.user_profile).not.toHaveProperty('nome');
  if(json.scope==='complete') expect(json.data.user_profile.nome).toBeTruthy();
  if(json.scope==='simple') expect(json.data.user_profile).toBeNull();
});

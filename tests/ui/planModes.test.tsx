import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { WebHyproRepository } from '@/core/storage';
import { useBayGymStore, setBayGymRepositoryForTesting } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';
vi.mock('@/components/avatar/Baymax3DCompanion', () => ({ Baymax3DCompanion: () => null }));
vi.mock('@/core/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/core/ai')>()),
  createGeminiClient: vi.fn(() => ({})),
  generateInitialProtocol: vi.fn(async () => ({
    plan: createValidSamplePlan(),
    summaryMarkdown: 'Relatório de teste',
  })),
}));
const s = useBayGymStore.getState;
beforeEach(async () => {
  setBayGymRepositoryForTesting(new WebHyproRepository({ forceMemory: true }));
  useBayGymStore.setState({
    activeTab: 'treino',
    activeWorkoutSession: null,
    settingsOpen: false,
    reviewOpen: false,
    activeTimer: null,
  });
  await s().init();
});
afterEach(async () => {
  cleanup();
  await s().clearApiKey();
  setBayGymRepositoryForTesting(null);
  vi.restoreAllMocks();
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
it('keeps a user-defined schedule through a local edit without calling Gemini', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Sem assistente/ }));
  fill('Idade em anos', '32');
  fill('Nome', 'Teste');
  click('Continuar');
  click('Continuar');
  click('Montar meu treino');
  fireEvent.click((await screen.findAllByText('Adicionar treino'))[0]);
  fireEvent.click(screen.getByRole('combobox',{name:/Adicionar exercício/}));
  fireEvent.click(screen.getByRole('option',{name:/Flexão de Braços/}));
  fill('Séries', '4');
  click('Salvar plano');
  await waitFor(() => expect(s().activePlan?.versao).toBe(1));
  expect(
    s().activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0]
      .series_validas_base
  ).toBe(4);
  click('Perfil');
  await screen.findByLabelText('Idade em anos');
  fill('Idade em anos', '33');
  click('Editar metas e treinos');
  click('Salvar plano');
  await waitFor(() => expect(s().activePlan?.versao).toBe(2));
  expect(s().userProfile?.idade).toBe(33);
  expect(s().planVersions).toHaveLength(2);
  expect(network).not.toHaveBeenCalled();
});
it('uses the assisted flow only on request and exposes the report', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Com assistente/ }));
  fill('Idade em anos', '32');
  click('Continuar');
  click('Continuar');
  click('Gerar meu plano');
  expect(s().activePlan).toBeNull();
  fill('Chave de acesso ao Gemini', 'fake-test');
  click('Gerar meu plano');
  await waitFor(() => expect(s().userProfile?.modo).toBe('assistente'));
  click('Protocolo');
  await screen.findByText('Relatório de teste');
  expect(screen.getByText('Gerar relatório e proposta')).toBeInTheDocument();
});

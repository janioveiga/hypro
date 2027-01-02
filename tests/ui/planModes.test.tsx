import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
const fill = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
it('keeps a user-defined schedule through a local edit without calling Gemini', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Sem assistente/ }));
  fill('Idade em anos', '32');
  fill('Nome', 'Teste');
  fireEvent.click(screen.getByText('Medidas corporais (opcional)'));
  fill(/Cintura/, '22');
  click('Continuar');
  expect(screen.getByText('Informe uma cintura de 45 a 180 cm.')).toBeInTheDocument();
  fill(/Cintura/, '72,5');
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
  expect(s().todayCheckin?.cintura_cm).toBe(72.5);
  await act(() => s().saveMeasurements(s().todayIso, { cintura_cm: 73 }));
  click('Perfil');
  await screen.findByLabelText('Idade em anos');
  fill('Idade em anos', '33');
  click('Editar metas e treinos');
  click('Salvar plano');
  await waitFor(() => expect(s().activePlan?.versao).toBe(2));
  expect(s().userProfile?.idade).toBe(33);
  expect(s().userProfile?.medidas_iniciais?.cintura_cm).toBe(72.5);
  expect(s().todayCheckin?.cintura_cm).toBe(73);
  expect(s().planVersions).toHaveLength(2);
  expect(network).not.toHaveBeenCalled();
});
it('uses the assisted flow only on request and exposes the report', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Com assistente/ }));
  fill('Idade em anos', '32');
  fill(/Tórax/, '90,5');
  click('Continuar');
  click('Continuar');
  click('Gerar meu plano');
  expect(s().activePlan).toBeNull();
  fill('Chave de acesso ao Gemini', 'fake-test');
  click('Gerar meu plano');
  await waitFor(() => expect(s().userProfile?.modo).toBe('assistente'));
  expect(s().todayCheckin?.torax_cm).toBe(90.5);
  click('Protocolo');
  await screen.findByText('Relatório de teste');
  expect(screen.getByText('Gerar relatório e proposta')).toBeInTheDocument();
});

it.each(['Sem assistente', 'Com assistente'])('exports a private planning file offline in %s and keeps the intake on import',async mode=>{
  const network = vi.spyOn(globalThis, 'fetch');
  const files = await import('@/core/storage/saveJsonFile');
  const download = vi.spyOn(files, 'saveJsonFile').mockResolvedValue({ shared: true });
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:new RegExp(mode)}));
  fill('Idade em anos','25');
  fill('Nome','Pessoa de teste');
  fill('Peso em quilogramas','61');
  fill(/Braço esquerdo/,'31,25');
  fill(/Cintura/,'72.5');
  click('Continuar');
  click('Continuar');
  fireEvent.click(screen.getByText('Primeiro plano com agente externo'));
  click('Salvar e exportar anamnese');
  await waitFor(()=>expect(download).toHaveBeenCalledTimes(1));
  const json = JSON.parse(download.mock.calls[0][1]);
  expect(json.tarefa).toBe('planejamento_inicial');
  expect(json.perfil_usuario).toMatchObject({idade:25,intervalo_revisao_dias:null});
  const baseline = json.perfil_usuario.medidas_iniciais;
  expect(baseline).toMatchObject({date:s().todayIso, braco_esquerdo_cm:31.25, cintura_cm:72.5, peso_jejum_kg:null});
  expect(Object.keys(baseline)).toHaveLength(11);
  expect(json.dicionario.campos['perfil_usuario.medidas_iniciais.peso_jejum_kg']).toMatchObject({
    nome:'peso_jejum_kg', tipo:'number', unidade:'kg', referencia:'perfil_usuario.medidas_iniciais.date',
  });
  expect(json.catalogo_ativo).toHaveLength(48);
  expect(download.mock.calls[0][1]).not.toContain('Pessoa de teste');
  expect(network).not.toHaveBeenCalled();
  cleanup();
  await s().init();
  expect(s().activePlan).toBeNull();
  await s().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
  expect(s().userProfile).toMatchObject({nome:'Pessoa de teste',idade:25});
  expect(s().userProfile?.medidas_iniciais).toEqual(baseline);
  expect(s().recentCheckins).toHaveLength(1);
  expect(s().todayCheckin).toMatchObject({braco_esquerdo_cm:31.25, cintura_cm:72.5, peso_jejum_kg:null});
  expect(s().activePlan?.data_proxima_revisao).toBeNull();
});

it('saves a goals-only plan with no available days, then edits the calorie goal',async()=>{
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:/Sem assistente/}));
  fill('Idade em anos','27');
  click('Continuar');click('Continuar');
  for(const day of ['Segunda','Quarta','Sexta']) click(day);
  click('Montar meu treino');
  fireEvent.click(await screen.findByRole('button',{name:'Salvar plano'}));
  await waitFor(()=>expect(s().activePlan?.versao).toBe(1));
  expect(s().recentCheckins).toHaveLength(0);
  expect(s().resolvedDay?.session).toBeNull();
  expect(s().resolvedDay?.cardioPrescribedToday).toBe(false);
  const plan=structuredClone(s().activePlan!);
  plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal=2235;
  cleanup();
  await s().saveCustomPlan(s().userProfile!,plan);
  expect(s().resolvedDay?.nutrition.calorias_kcal).toBe(2235);
});

it('edits an individual prescription and keeps its previous plan intact', async () => {
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:/Sem assistente/}));
  fill('Idade em anos','25');
  click('Continuar'); click('Continuar'); click('Montar meu treino');
  fireEvent.click((await screen.findAllByText('Adicionar treino'))[0]);
  fireEvent.click(screen.getByRole('combobox',{name:/Adicionar exercício/}));
  fireEvent.click(screen.getByRole('option',{name:/Flexão de Braços/}));
  click('Personalizar séries');
  click('Adicionar série válida');
  const choose = (type:string) => {
    fireEvent.click(screen.getByRole('combobox',{name:'Tipo da série 4',hidden:true}));
    fireEvent.click(screen.getByRole('option',{name:type,hidden:true}));
  };
  choose('Até a falha');
  click('Adicionar aquecimento');
  click('Salvar plano');
  await waitFor(()=>expect(s().activePlan?.versao).toBe(1));
  const exercise = () => s().activePlan!.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0];
  const first=exercise();
  expect(first.series_validas_base).toBe(4);
  expect(first.series_personalizadas?.[3]).toMatchObject({tipo_serie:'ate_falha',rir_alvo:0,carga_alvo_kg:null});
  expect(first.series_aquecimento_sugeridas).toHaveLength(2);
  click('Perfil');
  await screen.findByLabelText('Idade em anos');
  click('Editar metas e treinos');
  await screen.findByText('Voltar às séries iguais');
  choose('Drop set');
  click('Salvar plano');
  await waitFor(()=>expect(s().activePlan?.versao).toBe(2));
  expect(exercise().series_personalizadas?.[3].tipo_serie).toBe('drop_set');
  expect(first.series_personalizadas?.[3].tipo_serie).toBe('ate_falha');
});

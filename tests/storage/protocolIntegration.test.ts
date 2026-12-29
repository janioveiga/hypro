import {expect,it} from 'vitest';
import {openTestDatabase} from './sqliteHarness';
import {WebHyproRepository} from '@/core/storage';
import {setBayGymRepositoryForTesting,useBayGymStore} from '@/state/useBayGymStore';
import {parseProposal} from '@/core/engine/protocolExchange';
import {createReviewPacket} from '@/core/engine/reviewPacket';
import {reviewForSharing} from '@/core/engine/reviewPrivacy';
import {validateExchange} from '@/core/protocol/exchange';
import {describeExport} from '@/core/storage/dataDictionary';
import initial from '../fixtures/protocol/proposta-inicial.json';
import revised from '../fixtures/protocol/proposta-revisada.json';
import schema from '@/schemas/plano_ativo.schema.json';
import contract from '@/core/protocol/schemas/exchange.json';
import {getPromptCatalogSummary} from '@/core/catalog/exerciseCatalog';

it('freezes the shared schema and catalog to the actual app contract',()=>{
  const {$schema,$id,...local}=schema;
  expect(contract.$defs.plano).toEqual(local);
  expect(contract.$defs.catalogo.properties.exercicio_id.enum).toEqual(getPromptCatalogSummary().map(i=>i.exercicio_id));
});
it.each(['SQLite','web'])('initial → review → restore with research history on %s',async engine=>{
  const db=engine==='SQLite'?openTestDatabase(':memory:'):null;
  const repo=db?.repo??new WebHyproRepository({forceMemory:true});
  const state=useBayGymStore.getState;
  try {
    setBayGymRepositoryForTesting(repo);
    await state().init();
    await state().importPlanJsonOrBackup(JSON.stringify(initial));
    const packet=createReviewPacket(await repo.exportSnapshot(),'2027-01-05');
    const shared=describeExport({...reviewForSharing(packet,false) as object,tarefa:'revisao',versao_base:1,monitoramento:{},contrato:'1.0.0',catalogo_versao:'gymbay-3.0'});
    validateExchange('revisao',shared);
    validateExchange('dicionario',shared.dicionario);
    expect(packet.contexto_anterior).toEqual(initial.contexto_cientifico);
    expect(JSON.stringify(shared)).not.toContain('original_json');
    state().previewManualPlan(JSON.stringify(revised));
    expect(state().activePlan?.versao).toBe(1);
    await state().discardPendingPlanProposal();
    expect(state().planVersions).toHaveLength(1);
    state().previewManualPlan(JSON.stringify(revised));
    await state().installPendingPlanProposal();
    await state().init();
    expect(state().planVersions).toHaveLength(2);
    expect(state().activePlan?.data_proxima_revisao).toBeNull();
    expect(()=>state().previewManualPlan(JSON.stringify(revised))).toThrow(/plano atual/);
    const backup=await state().exportBackup();
    await state().importBackup(backup,'replace');
    const restored=createReviewPacket(await repo.exportSnapshot(),'2027-01-06');
    expect(restored.versao_contexto).toBe(2);
    expect(restored.contexto_anterior).toEqual(revised.contexto_cientifico);
    expect(restored.plano_ativo.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[0].exercicios[0].series_personalizadas?.[0].carga_alvo_kg).toBeNull();
  } finally {setBayGymRepositoryForTesting(null);db?.close();}
});
it('rejects unknown citations, blocked exercises and embedded secrets',()=>{
  const bad=structuredClone(initial);
  bad.contexto_cientifico.decisoes[0].pmids=['999'];
  expect(()=>parseProposal(JSON.stringify(bad),null,new Set())).toThrow(/Referência/);
  expect(()=>parseProposal(JSON.stringify(initial),null,new Set(['supino_inclinado_halter']))).toThrow(/bloqueado/);
  expect(()=>parseProposal(JSON.stringify({...initial,authorization:'x'}),null,new Set())).toThrow(/chaves/);
});

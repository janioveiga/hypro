import { reviewForSharing } from '@/core/engine/reviewPrivacy';
import { profileFromProtocol } from '@/core/storage/backupScopes';
import { expect, it } from 'vitest';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { createEmptyDatabaseSnapshot } from '@/core/storage/types';
import { createValidSamplePlan } from '../fixtures/samplePlan';

it('exports complete history separately from the bounded review period', () => {
  const snapshot = createEmptyDatabaseSnapshot();
  const plan = createValidSamplePlan();
  snapshot.plan_versions.push({
    id: 'private-plan-id',
    version: plan.versao,
    schema_version: plan.schema_version,
    created_at: plan.data_criacao,
    next_review_date: plan.data_proxima_revisao,
    trigger_event: 'planejamento_inicial',
    plan_json: JSON.stringify(plan),
    report_markdown: 'private-report',
    summary_diff_markdown: null,
    is_active: true,
  });
  snapshot.plan_versions.push({
    ...snapshot.plan_versions[0],
    id: 'older-plan',
    version: 0,
    plan_json: JSON.stringify({ ...plan, versao: 0, api_key: 'old-secret' }),
    is_active: false,
  });
  snapshot.pending_ai_queue.push(
    { id: 'photo', type: 'meal_photo', target_date: '2027-01-04', text_prompt: null,
      image_base64: 'photo-payload', mime_type: 'image/jpeg', status: 'pending',
      error_message: null, created_at: '2027-01-04T12:00:00Z' },
    { id: 'text', type: 'meal_text', target_date: '2027-01-04', text_prompt: 'Arroz',
      image_base64: null, mime_type: null, status: 'pending',
      error_message: null, created_at: '2027-01-04T12:00:00Z' },
  );
  snapshot.hydration_logs.push(
    { id: 'private-water-id', date: '2027-01-04', logged_at: '2027-01-04T12:00:00Z', agua_ml: 300, modo_registro: 'copos' },
    { id: 'another-water-id', date: '2027-01-04', logged_at: '2027-01-04T13:00:00Z', agua_ml: 200, modo_registro: 'copos' },
    { id: 'old-water', date: '2026-11-01', logged_at: '2026-11-01T12:00:00Z', agua_ml: 700, modo_registro: 'copos' },
  );

  const packet = createReviewPacket(snapshot, '2027-01-04');
  expect(packet.plano_ativo).toEqual(plan);
  expect(packet.periodo.fim).toBe('2027-01-04');
  expect(packet.resumo_logs.hidratacao).toEqual([
    { data: '2027-01-04', modo_registro: 'copos', agua_ml: 500 },
  ]);
  expect(packet.catalogo_exercicios_permitidos.length).toBeLessThanOrEqual(50);
  expect(packet.historico).toEqual({ inicio: '2026-11-01', fim: '2027-01-04' });
  expect(packet.dados_completos.hydration_logs).toEqual(snapshot.hydration_logs);
  expect(packet.dados_completos.plan_versions).toHaveLength(2);
  expect(JSON.parse(packet.dados_completos.plan_versions[1].plan_json).versao).toBe(0);
  expect(packet.dados_completos.pending_ai_queue.map(({ id }) => id)).toEqual(['text']);
  expect(snapshot.pending_ai_queue[0].image_base64).toBe('photo-payload');
  expect(JSON.stringify(packet)).not.toMatch(/old-secret|photo-payload|image_base64/);
});

it('requires an active plan', () => {
  expect(() => createReviewPacket(createEmptyDatabaseSnapshot(), '2027-01-04'))
    .toThrow('Nenhum plano ativo encontrado.');
});

it('shares a separate masked history without changing personal data or catalog IDs', () => {
  const snapshot = createEmptyDatabaseSnapshot();
  const plan = createValidSamplePlan();
  const now = '2027-01-04T12:00:00Z';
  snapshot.user_profile = {...profileFromProtocol(plan, now), nome:'Nome (Teste)', preferencias_rotina:'Contato teste@example.org'};
  snapshot.plan_versions.push({
    id:'private-id',version:1,schema_version:plan.schema_version,created_at:now,
    next_review_date:plan.data_proxima_revisao,trigger_event:'planejamento_inicial',
    plan_json:JSON.stringify({...plan,perfil_resumo:{...plan.perfil_resumo,objetivo_principal:'Nome (Teste) treina'}}),
    report_markdown:'Nome (Teste)',summary_diff_markdown:null,is_active:true
  });
  const packet = createReviewPacket(snapshot, '2027-01-04');
  const full = JSON.stringify(packet);
  const json = JSON.stringify(reviewForSharing(packet,false));
  expect(json).not.toMatch(/Nome \(Teste\)|teste@example|private-id|modelo_agente_protocolo/i);
  const masked = JSON.parse(json);
  expect(masked.dados_completos.user_profile).not.toHaveProperty('nome');
  expect(masked.catalogo_exercicios_permitidos).toEqual(packet.catalogo_exercicios_permitidos);
  expect(JSON.parse(masked.dados_completos.plan_versions[0].plan_json).perfil_resumo.objetivo_principal).toBe('[perfil] treina');
  expect(JSON.stringify(reviewForSharing(packet,true))).toBe(full);
  expect(full).toContain('Nome (Teste)');
});

it('bounds a manual summary to inclusive dates, retaining all history and an independent weight window',()=>{
  const data=createEmptyDatabaseSnapshot();
  const plan=createValidSamplePlan();
  data.plan_versions.push({
    id:'v1',version:1,schema_version:plan.schema_version,created_at:plan.data_criacao,
    next_review_date:plan.data_proxima_revisao,trigger_event:'planejamento_inicial',
    plan_json:JSON.stringify(plan),report_markdown:null,summary_diff_markdown:null,is_active:true,
  });
  for(let i=1;i<=31;i++) {
    const date='2027-01-'+String(i).padStart(2,'0');
    data.daily_checkins.push({
      id:date,date,peso_jejum_kg:i===31?99:70,cintura_cm:null,creatina_tomada:false,
      fadiga_1_5:3,nota_excecao_tipo:'nenhuma',nota_excecao_texto:null,
    });
  }
  const chosen={inicio:'2027-01-29',fim:'2027-01-30'};
  const report = createReviewPacket(data,'2027-01-31',chosen);
  expect(report.agregados.janela).toEqual({...chosen,total_dias:2});
  expect(report.agregados.peso).toMatchObject({peso_status:'valido',tendencia_peso_kg_sem:0,pesagens_janela_28_40d:30});
  expect(report.resumo_logs.autoavaliacao.map(r=>r.data)).toEqual([chosen.inicio,chosen.fim]);
  expect(report.dados_completos.daily_checkins).toHaveLength(31);
  expect(report.plano_ativo.data_proxima_revisao).toBe(plan.data_proxima_revisao);
  expect(createReviewPacket(data,'2027-01-31',{...chosen,inicio:chosen.fim}).agregados.janela.total_dias).toBe(1);
  for(const period of [{...chosen,inicio:''},{...chosen,inicio:'2027-01-31'},{...chosen,fim:'2027-02-01'},{...chosen,inicio:'2026-02-30'}])
    expect(()=>createReviewPacket(data,'2027-01-31',period)).toThrow();
});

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

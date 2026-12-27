import { expect, it } from 'vitest';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { createEmptyDatabaseSnapshot } from '@/core/storage/types';
import { createValidSamplePlan } from '../fixtures/samplePlan';

it('exports the active plan, a bounded review period and compact records', () => {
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
  expect(JSON.stringify(packet)).not.toMatch(/private-plan-id|private-report|private-water-id|pending_ai_queue/);
});

it('requires an active plan', () => {
  expect(() => createReviewPacket(createEmptyDatabaseSnapshot(), '2027-01-04'))
    .toThrow('Nenhum plano ativo encontrado.');
});

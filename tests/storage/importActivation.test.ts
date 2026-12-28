import { expect, it } from 'vitest';
import { openTestDatabase } from './sqliteHarness';
import { mkdtempSync, rmSync } from 'node:fs';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createReviewPacket } from '@/core/engine/reviewPacket';

it('activates a repeated source revision in SQLite and reopens the exact original from a full backup', async () => {
  const folder = mkdtempSync('./.test-gymbay-');
  const file = folder + '/db';
  let db = openTestDatabase(file);
  const state = useBayGymStore.getState;
  try {
    setBayGymRepositoryForTesting(db.repo);
    const plan = createValidSamplePlan();
    await state().importPlanJsonOrBackup(JSON.stringify(plan));
    plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal = 2222;
    const raw = JSON.stringify({plano_ativo:plan,relatorio_tecnico_markdown:'Teste de origem',autor:'externo'},null,2);
    state().previewManualPlan(raw);
    await state().installPendingPlanProposal();
    db.close();
    db = openTestDatabase(file);
    setBayGymRepositoryForTesting(db.repo);
    await state().init();
    expect(state().resolvedDay?.nutrition.calorias_kcal).toBe(2222);
    expect(state().planVersions.map(p=>[p.version,p.is_active])).toEqual([[2,true],[1,false]]);
    const full = await state().exportBackup();
    expect(JSON.stringify(createReviewPacket(JSON.parse(full).data,state().todayIso))).not.toContain('original_json');
    await state().importBackup(full,'replace');
    expect((await db.repo.getActivePlanVersion())?.original_json).toBe(raw);
  } finally {
    db.close();
    setBayGymRepositoryForTesting(null);
    rmSync(folder,{recursive:true,force:true});
  }
});

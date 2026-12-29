import releases from '@/releases.json';
import { it, expect } from 'vitest';
import { describeExport, storageDictionary } from '@/core/storage/dataDictionary';
import {
  createEmptyDatabaseSnapshot,
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { reviewForSharing } from '@/core/engine/reviewPrivacy';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { withMeasurements } from '@/core/engine/measurements';
import { profileFromProtocol } from '@/core/storage/backupScopes';
import { buildInitialPlanningPrompt } from '@/core/ai/prompts';

const today = '2027-01-04';
it('describes nullable fields and relationships even if there has been no measurement of that type', async () => {
  const db = new WebHyproRepository({ forceMemory: true });
  await db.saveDailyCheckin(
    withMeasurements(undefined, today, today, { peso_jejum_kg: 60 }),
  );
  for (const scope of ['simple', 'complete'] as const) {
    const raw = await exportBackupJson(db, scope, today);
    const json = JSON.parse(raw);
    const fields = json.dicionario.campos;
    expect(json.data.daily_checkins[0].braco_direito_cm).toBeNull();
    expect(fields['data.daily_checkins[].braco_direito_cm']).toMatchObject({
      nome: 'braco_direito_cm',
      tipo: 'number',
      unidade: 'cm',
      referencia: 'data.daily_checkins[].date',
    });
    expect(fields['data.daily_checkins[].creatina_tomada'].tipo).toBe(
      'boolean',
    );
    expect(fields['data.active_timer'].tipo).toBe('object');
    const dest = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(dest, raw);
    expect(await dest.getDailyCheckins()).toEqual(await db.getDailyCheckins());
  }
});
it('uses the same session reference in summaries and anonymous history without leaking it in the dictionary', () => {
  const data = createEmptyDatabaseSnapshot();
  const plan = createValidSamplePlan();
  data.plan_versions = [
    {
      id: 'p',
      version: 1,
      schema_version: '1.1.0',
      created_at: plan.data_criacao,
      next_review_date: null,
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      is_active: true,
      report_markdown: null,
      summary_diff_markdown: null,
    },
  ];
  data.workout_sessions = [
    {
      id: 'private-workout',
      sessao_id: 'workout',
      plan_version: 1,
      date: today,
      status: 'completed',
      started_at: today + 'T07:00:00Z',
      finished_at: null,
      tempo_total_treino_min: null,
      override_type_applied: null,
    },
  ];
  const packet = createReviewPacket(data, today);
  packet.agregados.trocas_pontuais.push({
    date: today,
    session_id: 'private-workout',
    prescrito_exercicio_id: 'a',
    executado_exercicio_id: 'b',
    motivo: null,
    series_executadas: 1,
  });
  const file = describeExport(reviewForSharing(packet, false));
  const share = JSON.parse(JSON.stringify(file));
  expect(share.agregados.trocas_pontuais[0].session_id).toBe(
    share.dados_completos.workout_sessions[0].id,
  );
  expect(JSON.stringify(file)).not.toContain('private-workout');
  const fields = file.dicionario.campos;
  expect(fields['dados_completos.workout_sessions[].finished_at'].tipo).toBe(
    'string',
  );
  expect(
    fields['dados_completos.plan_versions[].plan_json::intervalo_revisao_dias']
      .tipo,
  ).toBe('integer');
  expect(fields['agregados.trocas_pontuais[].session_id'].referencia).toBe(
    'dados_completos.workout_sessions[].id',
  );
  const profile = profileFromProtocol(plan, plan.data_criacao);
  const planning = describeExport(
    JSON.parse(buildInitialPlanningPrompt(profile).userPrompt),
  );
  expect(planning.dicionario.campos['perfil_usuario.meta_objetivo'].tipo).toBe(
    'object',
  );
  expect(planning.dicionario.campos['perfil_usuario.nome']).toBeUndefined();
});

it('documents empty tables without creating rows or resetting local preferences on merge', async () => {
  const { keys } = await import('@/core/storage/profileSettings');
  const repo = new WebHyproRepository({ forceMemory: true });
  const previous = localStorage.getItem(keys.showCalories);
  try {
    localStorage.removeItem(keys.showCalories);
    const backup = await exportBackupJson(repo);
    const file = JSON.parse(backup);
    const fields = file.dicionario.campos;
    expect(file.data.set_logs).toEqual([]);
    expect(fields['data.set_logs'].tipo_item).toBe('object');
    expect(fields['data.set_logs[].red_flags'].tipo_item).toBe('string');
    expect(fields['data.set_logs[].carga_kg']).toMatchObject({
      nome: 'carga_kg',
      tipo: 'number',
      unidade: 'kg',
      referencia: 'data.set_logs[]',
    });
    expect(fields['data.user_profile.modo'].tipo).toBe('string');
    expect(fields['data.plan_versions[].original_json'].tipo).toBe('string');
    expect(file.settings.showCalories).toBeNull();
    expect(fields['settings.showCalories'].tipo).toBe('boolean');
    expect(fields['settings.appearance'].tipo).toBe('object');
    localStorage.setItem(keys.showCalories, 'false');
    await validateAndImportBackupJson(repo, backup);
    expect(localStorage.getItem(keys.showCalories)).toBe('false');
    expect(await repo.exportSnapshot()).toEqual(createEmptyDatabaseSnapshot());
    const simple = JSON.parse(await exportBackupJson(repo, 'simple'));
    expect(simple.dicionario.campos['settings.showCalories']).toBeUndefined();
    expect(
      simple.dicionario.campos['data.plan_versions[].original_json'],
    ).toBeUndefined();
  } finally {
    if (previous === null) localStorage.removeItem(keys.showCalories);
    else localStorage.setItem(keys.showCalories, previous);
  }
});

it('exports only storage definitions, including empty groups, at the current app revision', () => {
  const dictionary = storageDictionary();
  expect(dictionary.versao_app).toBe(releases[0].version);
  expect(dictionary.revisao).toBe(releases[0].code);
  const fields = dictionary.campos;
  expect(Object.keys(fields).every(path => path === 'data' || path.startsWith('data.'))).toBe(true);
  for (const key of Object.keys(createEmptyDatabaseSnapshot()))
    expect(fields['data.' + key]).toBeDefined();
  expect(fields['data.set_logs[].exercise_execution_id'].referencia).toBe('data.exercise_executions[].id');
  expect(fields['data.daily_checkins[].creatina_tomada'].tipo).toBe('boolean');
  expect(fields['data.daily_checkins[].braco_esquerdo_cm'].unidade).toBe('cm');
});

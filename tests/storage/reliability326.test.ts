import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WebHyproRepository,
  SqliteHyproRepository,
  createEmptyDatabaseSnapshot,
  createDefaultGamificationState,
  exportBackupJson,
  previewBackupImport,
  validateAndImportBackupJson,
  type HyproDatabaseSnapshot,
} from '@/core/storage';
import { recentSnapshot, mergeSnapshots } from '@/core/storage/backupScopes';
import { keys, readSettings, restoreSettings } from '@/core/storage/profileSettings';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import { openTestDatabase } from './sqliteHarness';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDirs: string[] = [];
function makeSqlitePath() {
  const dir = mkdtempSync(join(tmpdir(), 'gymbay-326-'));
  tempDirs.push(dir);
  return join(dir, 'test.sqlite');
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('GymBay 3.26 — WebHyproRepository atomicity and parity', () => {
  it('does not corrupt memorySnapshot when writeSnapshot fails and serializes concurrent writes', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    await repo.saveHydrationLog({
      id: 'h1',
      date: '2027-01-10',
      logged_at: '2027-01-10T10:00:00Z',
      agua_ml: 250,
      modo_registro: 'copos',
    });

    const spy = vi.spyOn(repo as unknown as { writeSnapshot: () => Promise<void> }, 'writeSnapshot');
    spy.mockRejectedValueOnce(new Error('QuotaExceededError'));

    await expect(
      repo.saveHydrationLog({
        id: 'h2',
        date: '2027-01-10',
        logged_at: '2027-01-10T11:00:00Z',
        agua_ml: 500,
        modo_registro: 'estimativa_fim_dia',
      })
    ).rejects.toThrow('QuotaExceededError');

    // Failed write must NOT leave h2 in memorySnapshot
    const logs = await repo.getHydrationLogs();
    expect(logs.map((l) => l.id)).toEqual(['h1']);

    // Concurrent writes serialize cleanly without losing either entry
    await Promise.all([
      repo.saveHydrationLog({
        id: 'h3',
        date: '2027-01-09',
        logged_at: '2027-01-09T23:00:00Z',
        agua_ml: 300,
        modo_registro: 'copos',
      }),
      repo.saveHydrationLog({
        id: 'h4',
        date: '2027-01-10',
        logged_at: '2027-01-10T08:00:00Z',
        agua_ml: 400,
        modo_registro: 'copos',
      }),
    ]);

    const sorted = await repo.getHydrationLogs();
    expect(sorted.map((l) => l.id)).toEqual(['h3', 'h4', 'h1']);
  });

  it('orders meals, favorites, and pending queue deterministically and prevents duplicate initialExercises', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    await repo.saveMealLog({
      id: 'm_late_retro',
      date: '2027-01-08',
      logged_at: '2027-01-10T20:00:00Z',
      nome_refeicao: 'Retro',
      carboidrato_g: 10,
      fibras_g: 2,
      proteina_g: 10,
      gordura_g: 2,
      calorias_kcal: 100,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [],
    });
    await repo.saveMealLog({
      id: 'm_today',
      date: '2027-01-10',
      logged_at: '2027-01-10T08:00:00Z',
      nome_refeicao: 'Café',
      carboidrato_g: 20,
      fibras_g: 3,
      proteina_g: 15,
      gordura_g: 5,
      calorias_kcal: 185,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [],
    });
    expect((await repo.getMealLogs()).map((m) => m.id)).toEqual(['m_late_retro', 'm_today']);

    await repo.saveMealFavorite({
      id: 'fav2',
      nome_refeicao: 'Segundo',
      carboidrato_g: 10,
      fibras_g: 1,
      proteina_g: 10,
      gordura_g: 1,
      calorias_kcal: 90,
      itens: [],
      created_at: '2027-01-10T10:00:00Z',
    });
    await repo.saveMealFavorite({
      id: 'fav1',
      nome_refeicao: 'Primeiro',
      carboidrato_g: 10,
      fibras_g: 1,
      proteina_g: 10,
      gordura_g: 1,
      calorias_kcal: 90,
      itens: [],
      created_at: '2027-01-09T10:00:00Z',
    });
    expect((await repo.getMealFavorites()).map((f) => f.id)).toEqual(['fav1', 'fav2']);

    await repo.enqueuePendingAiItem({
      id: 'q2',
      type: 'meal_text',
      target_date: '2027-01-10',
      text_prompt: 'b',
      image_base64: null,
      mime_type: null,
      status: 'pending',
      error_message: null,
      created_at: '2027-01-10T12:00:00Z',
    });
    await repo.enqueuePendingAiItem({
      id: 'q1',
      type: 'meal_text',
      target_date: '2027-01-10',
      text_prompt: 'a',
      image_base64: null,
      mime_type: null,
      status: 'pending',
      error_message: null,
      created_at: '2027-01-10T09:00:00Z',
    });
    expect((await repo.getPendingAiQueue()).map((q) => q.id)).toEqual(['q1', 'q2']);

    const session = {
      id: 'ws1',
      date: '2027-01-10',
      plan_version: 1,
      sessao_id: 's1',
      started_at: '2027-01-10T10:00:00Z',
      finished_at: null,
      status: 'in_progress' as const,
      tempo_total_treino_min: null,
      override_type_applied: null,
    };
    const exec = {
      id: 'ex1',
      session_id: 'ws1',
      exercicio_id: 'supino_reto_barra',
      substituted_exercicio_id: null,
      substitution_reason: null,
      ordem_prescrita: 1,
      ordem_executada: 1,
      concluido_direto: false,
      prescribed_sets: 3,
      prescribed_reps_min: 8,
      prescribed_reps_max: 12,
      prescribed_rir_min: 1,
      prescribed_rir_max: 2,
      prescribed_rest_seg: 120,
    };
    await repo.saveWorkoutSession(session, [exec]);
    await repo.saveWorkoutSession(session, [exec]);
    expect(await repo.getExerciseExecutionsBySession('ws1')).toHaveLength(1);
  });

  it('rejects unknown setActivePlanVersion without clearing active plan and persists gamification award atomically', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    await repo.savePlanVersion({
      id: 'pv1',
      version: 1,
      schema_version: '1.1.0',
      is_active: true,
      created_at: '2027-01-01T10:00:00Z',
      next_review_date: null,
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(createValidSamplePlan()),
      report_markdown: null,
      summary_diff_markdown: null,
    });
    await expect(repo.setActivePlanVersion('missing_id')).rejects.toThrow();
    expect((await repo.getActivePlanVersion())?.id).toBe('pv1');

    const gamState = { ...createDefaultGamificationState(), total_xp: 25, last_active_date: '2027-01-10' };
    const gamEvent = {
      id: 'xp1',
      date: '2027-01-10',
      created_at: '2027-01-10T10:00:00Z',
      category: 'hidratacao' as const,
      xp: 25,
      label: 'Meta',
      precision_bonus: false,
    };
    await repo.saveGamificationAward(gamState, gamEvent);
    expect((await repo.getGamificationState()).total_xp).toBe(25);
    expect((await repo.getGamificationEvents()).map((e) => e.id)).toEqual(['xp1']);
  });
});

describe('GymBay 3.26 — SqliteHyproRepository resilience and migrations', () => {
  it('resets dbPromise after transient open failure, skips corrupt JSON rows, normalizes checkin date PK, and saves XP atomically', async () => {
    const repo = new SqliteHyproRepository();
    const sqlite = (repo as unknown as { sqlite: { checkConnectionsConsistency: () => Promise<{ result: boolean }> } }).sqlite;
    const origCheck = sqlite.checkConnectionsConsistency.bind(sqlite);
    const spy = vi.spyOn(sqlite, 'checkConnectionsConsistency').mockRejectedValueOnce(new Error('transient open error'));
    await expect(repo.getUserProfile()).rejects.toThrow('transient open error');
    expect(Reflect.get(repo, 'dbPromise')).toBeNull();
    spy.mockImplementation(origCheck);

    const handle = openTestDatabase(makeSqlitePath());
    try {
      handle.exec(
        `INSERT INTO hydration_logs (id, date, logged_at, payload_json) VALUES ('bad', '2027-01-10', '2027-01-10T10:00:00Z', '{broken')`
      );
      await handle.repo.saveHydrationLog({
        id: 'good',
        date: '2027-01-10',
        logged_at: '2027-01-10T11:00:00Z',
        agua_ml: 300,
        modo_registro: 'copos',
      });
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const hydro = await handle.repo.getHydrationLogs();
      expect(hydro.map((h) => h.id)).toEqual(['good']);
      expect(warnSpy).toHaveBeenCalled();

      await handle.repo.saveUserProfile(
        {
          id: 'default',
          nome: 'Teste',
          idade: 30,
          sexo: 'masculino',
          altura_cm: 180,
          peso_inicial_kg: 80,
          gordura_corporal_estimada_pct: null,
          objetivo_principal: 'Hipertrofia',
          meta_objetivo: null,
          nivel_experiencia: 'intermediario',
          disponibilidade_dias_semana_lista: ['segunda', 'quarta', 'sexta'],
          duracao_sessao_min: { min: 45, max: 60 },
          duracao_por_dia_min: null,
          janela_horario_preferencial: null,
          equipamentos: 'academia_completa',
          restricoes_movimento: [],
          preferencias_rotina: '',
          intervalo_revisao_dias: 20,
          data_inicio_creatina: null,
          usa_creatina: true,
          modelo_agente_protocolo: 'gemini-4-neon',
          modelo_assistente_rapido: 'gemini-helium',
          created_at: '2027-01-01T00:00:00Z',
          updated_at: '2027-01-01T00:00:00Z',
        },
        {
          id: 'c1',
          date: '2027-01-10T08:00:00Z',
          fadiga_1_5: 2,
          nota_excecao_tipo: 'nenhuma',
          nota_excecao_texto: null,
          creatina_tomada: true,
          peso_jejum_kg: 80,
          cintura_cm: null,
        }
      );
      const checkins = await handle.repo.getDailyCheckins('2027-01-10', '2027-01-10');
      expect(checkins).toHaveLength(1);
      expect(checkins[0].peso_jejum_kg).toBe(80);

      await handle.repo.saveGamificationAward(
        { ...createDefaultGamificationState(), total_xp: 50 },
        {
          id: 'ev_sq',
          date: '2027-01-10',
          created_at: '2027-01-10T10:00:00Z',
          category: 'treino',
          xp: 50,
          label: 'Treino',
          precision_bonus: false,
        }
      );
      expect((await handle.repo.getGamificationState()).total_xp).toBe(50);
      expect((await handle.repo.getGamificationEvents()).map((e) => e.id)).toEqual(['ev_sq']);
    } finally {
      handle.close();
    }
  });
});

describe('GymBay 3.26 — Backup scopes, BOM, secret sanitization, and settings restore', () => {
  it('keeps older active favorites, clinical flags, and late-evening local timestamps inside simple 20d backup', () => {
    const end = '2027-01-10';
    const data = createEmptyDatabaseSnapshot();
    // Simulate late evening in negative UTC offset (e.g. UTC-3: 2027-01-10 22:30 local -> 2027-01-11T01:30Z)
    const lateEveningDate = new Date(2027, 0, 10, 22, 30, 0).toISOString();
    data.meal_favorites = [
      {
        id: 'old_fav',
        nome_refeicao: 'Frango clássico',
        carboidrato_g: 30,
        fibras_g: 2,
        proteina_g: 40,
        gordura_g: 5,
        calorias_kcal: 325,
        itens: [],
        created_at: '2026-01-01T10:00:00Z',
      },
    ];
    data.clinical_flags = [
      {
        exercicio_id: 'agachamento_barra_livre',
        status: 'alerta_amarelo',
        updated_at: '2026-01-01T10:00:00Z',
        note: 'Desconforto leve',
      },
    ];
    data.avatar_insights = [
      {
        id: 'ins1',
        created_at: lateEveningDate,
        source: 'local',
        mood: 'neutro',
        message: 'Insight noturno',
      },
    ];

    const simple = recentSnapshot(data, end);
    expect(simple.meal_favorites.map((f) => f.id)).toEqual(['old_fav']);
    expect(simple.clinical_flags.map((c) => c.exercicio_id)).toEqual(['agachamento_barra_livre']);
    expect(simple.avatar_insights.map((a) => a.id)).toEqual(['ins1']);
  });

  it('handles UTF-8 BOM, sanitizes original_json secrets on export, rejects corrupt original_json clearly, and tolerates corrupt proposal settings', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    const plan = createValidSamplePlan();
    await repo.savePlanVersion({
      id: 'pv_secret',
      version: 1,
      schema_version: '1.1.0',
      is_active: true,
      created_at: '2027-01-01T10:00:00Z',
      next_review_date: null,
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      original_json: JSON.stringify({ ...plan, api_key: 'SECRET_TEST_123' }),
      report_markdown: null,
      summary_diff_markdown: null,
    });
    localStorage.setItem(keys.proposal, '{corrupt_json');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const settings = readSettings();
    expect(settings.proposal).toBeUndefined();
    expect(warnSpy).toHaveBeenCalled();

    const exported = await exportBackupJson(repo, 'complete', '2027-01-10');
    expect(exported).not.toContain('SECRET_TEST_123');

    const withBom = '\uFEFF' + exported;
    const summary = previewBackupImport(withBom);
    expect(summary.scope).toBe('complete');

    const badOriginal = JSON.parse(exported) as { data: HyproDatabaseSnapshot };
    badOriginal.data.plan_versions[0].original_json = '{invalid_orig';
    expect(() => previewBackupImport(JSON.stringify(badOriginal))).toThrow(/original/i);

    // Replace restore with undefined settings must clear stale local preferences
    localStorage.setItem(keys.avatar, 'tech');
    await restoreSettings(undefined, true, async () => {});
    expect(localStorage.getItem(keys.avatar)).toBeNull();

    // mergeSnapshots keeps the newer clinical_flag
    const a = createEmptyDatabaseSnapshot();
    const b = createEmptyDatabaseSnapshot();
    a.clinical_flags = [{ exercicio_id: 'ex1', status: 'alerta_vermelho', updated_at: '2027-01-10T10:00:00Z', note: 'recente' }];
    b.clinical_flags = [{ exercicio_id: 'ex1', status: 'alerta_amarelo', updated_at: '2027-01-01T10:00:00Z', note: 'antigo' }];
    expect(mergeSnapshots(a, b).clinical_flags[0].note).toBe('recente');

    // validateAndImportBackupJson accepts BOM cleanly
    const target = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(target, withBom, 'replace');
    expect((await target.getActivePlanVersion())?.id).toBe('pv_secret');
  });
});

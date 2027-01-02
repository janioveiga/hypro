import { extraKeys } from '@/core/types/measurements';
import {openTestDatabase} from './sqliteHarness';
import {mkdtempSync,rmSync} from 'node:fs';
import {keys,readSettings} from '@/core/storage/profileSettings';
import { onTestFinished, describe, it, expect, beforeEach, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createHyproRepository,
  WebHyproRepository,
  secureKeyStore,
  WEB_GEMINI_KEY_STORAGE_KEY,
  exportBackupJson,
  previewBackupImport,
  validateAndImportBackupJson,
} from '@/core/storage';
import { computeElapsedTimerSec } from '@/core/engine/metricsEngine';
import { createValidSamplePlan } from '../fixtures/samplePlan';
import type {
  ActiveTimerSnapshot,
  CardioLog,
  DailyCheckinLog,
  ExerciseExecutionLog,
  HydrationLog,
  MealFavorite,
  MealLog,
  PendingAiQueueItem,
  PlanVersionRecord,
  SetLog,
  SleepLog,
  UserProfile,
  WorkoutSessionLog,
} from '@/core/types/logs';

describe('Local-First Storage Repository, Secure Keystore & Export/Import Backup', () => {
  let repo: WebHyproRepository;

  beforeEach(async () => {
    repo = new WebHyproRepository({ forceMemory: true });
    await secureKeyStore.clearGeminiApiKey();
  });

  it('creates a working repository via createHyproRepository() in web/test environments', async () => {
    const factoryRepo = createHyproRepository();
    const state = await factoryRepo.getGamificationState();
    expect(state.level).toBe(1);
    expect(state.total_xp).toBe(0);
  });

  it.each(['IndexedDB','SQLite'])('writes all 18 data groups via %s, reopens and restores both repositories', async (engine) => {
    vi.stubGlobal('indexedDB',new IDBFactory());
    const dir=mkdtempSync('./.test-gymbay-write-');
    const path=dir+'/daily.db';
    const dbName='all-records';
    let native=engine==='SQLite'?openTestDatabase(path):null;
    const repo=native?.repo??new WebHyproRepository({dbName});
    onTestFinished(()=>{
      native?.close();
      vi.unstubAllGlobals();
      rmSync(dir,{recursive:true,force:true});
    });
    const profile: UserProfile = {
      id: 'default',
      nome: 'Atleta Teste',
      idade: 26,
      sexo: 'masculino',
      altura_cm: 175,
      peso_inicial_kg: 70,
      gordura_corporal_estimada_pct: 14,
      objetivo_principal: 'Hipertrofia',
      meta_objetivo: null,
      nivel_experiencia: 'intermediario',
      disponibilidade_dias_semana_lista: ['segunda', 'terca', 'quinta', 'sexta'],
      duracao_sessao_min: { min: 45, max: 75 },
      duracao_por_dia_min: null,
      janela_horario_preferencial: 'manha',
      equipamentos: 'Academia completa',
      restricoes_movimento: [],
      preferencias_rotina: '',
      intervalo_revisao_dias: 20,
      data_inicio_creatina: '2027-01-04',
      usa_creatina: true,
      modelo_agente_protocolo: 'gemini-4-neon',
      modelo_assistente_rapido: 'gemini-helium',
      created_at: '2027-01-04T08:00:00Z',
      updated_at: '2027-01-04T08:00:00Z',
    };
    await repo.saveUserProfile(profile);
    expect((await repo.getUserProfile())?.nome).toBe('Atleta Teste');

    const samplePlan = createValidSamplePlan();
    const pv1: PlanVersionRecord = {
      id: 'pv-1',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-04T08:00:00Z',
      next_review_date: '2027-01-24',
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(samplePlan),
      report_markdown: '# Relatório v1',
      summary_diff_markdown: null,
      is_active: true,
    };
    await repo.savePlanVersion(pv1);
    expect((await repo.getActivePlanVersion())?.version).toBe(1);

    // Disabled exercises toggle
    await repo.setExerciseDisabled('agachamento_livre', true, 'Preferência');
    expect((await repo.getDisabledExercises()).map((d) => d.exercicio_id)).toEqual(['agachamento_livre']);
    await repo.setExerciseDisabled('agachamento_livre', false);
    expect(await repo.getDisabledExercises()).toEqual([]);

    // Clinical flags
    await repo.saveClinicalFlag({
      exercicio_id: 'desenvolvimento_barra',
      status: 'alerta_amarelo',
      updated_at: '2027-01-04T09:00:00Z',
      note: 'Desconforto leve',
    });
    expect(await repo.getClinicalFlags()).toHaveLength(1);

    // Workout session + execution (troca pontual & concluido_direto) + sets
    const ws: WorkoutSessionLog = {
      id: 'ws-1',
      date: '2027-01-04',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: '2027-01-04T08:00:00Z',
      finished_at: '2027-01-04T09:00:00Z',
      tempo_total_treino_min: 60,
      override_type_applied: null,
      status: 'completed',
    };
    await repo.saveWorkoutSession(ws);
    expect((await repo.getWorkoutSessionById('ws-1'))?.sessao_id).toBe('seg_upper_a');

    const exec1: ExerciseExecutionLog = {
      id: 'exec-1',
      session_id: 'ws-1',
      exercicio_id: 'supino_inclinado_halter',
      substituted_exercicio_id: null,
      substitution_reason: null,
      ordem_prescrita: 1,
      ordem_executada: 1,
      concluido_direto: false,
      prescribed_sets: 3,
      prescribed_reps_min: 6,
      prescribed_reps_max: 10,
      prescribed_rir_min: 1,
      prescribed_rir_max: 2,
      prescribed_rest_seg: 150,
    };
    await repo.saveExerciseExecution(exec1);

    const set1: SetLog = {
      id: 'set-1',
      exercise_execution_id: 'exec-1',
      set_index: 1,
      tipo_serie: 'trabalho',
      status_serie: 'concluida',
      carga_kg: 44,
      reps_feitas: 8,
      rir_real: 2,
      tempo_execucao_serie_seg: 28,
      descanso_real_seg: 150,
      amplitude_rom: 'completa',
      fadiga_alta_serie: false,
      dor_0_10: null,
      red_flags: [],
      started_at: '2027-01-04T08:05:00Z',
      finished_at: '2027-01-04T08:05:28Z',
    };
    await repo.saveSetLog(set1);
    expect(await repo.getSetLogsByExecution('exec-1')).toHaveLength(1);
    const lastLoads = await repo.getLastWorkingLoadsByExercise();
    expect(lastLoads['supino_inclinado_halter']).toBe(44);

    // Cardio, meals, favorites, offline queue, hydration, sleep, checkin, gamification, insights
    const cardio: CardioLog = {
      id: 'c-1',
      date: '2027-01-06',
      is_alternativo: false,
      modalidade: 'Esteira',
      intensidade: 'Z2',
      impacto: 'baixo',
      relacao_treino: 'descanso',
      duracao_meta_min: 25,
      duracao_real_seg: 1500,
      tempo_prolongado_seg: 120,
      started_at: '2027-01-06T08:00:00Z',
      finished_at: '2027-01-06T08:27:00Z',
    };
    await repo.saveCardioLog(cardio);
    for (const scope of ['simple', 'complete'] as const) {
      const raw = await exportBackupJson(repo, scope, cardio.date);
      const wire = JSON.parse(raw);
      expect(wire.data.exercise_executions[0].encerramento).toBeNull();
      expect(wire.data.cardio_logs[0]).toMatchObject({origem_registro:null,distancia_km:null});
      expect(() => previewBackupImport(raw)).not.toThrow();
      wire.data.exercise_executions[0].encerramento = {tipo:'invalid'};
      expect(() => previewBackupImport(JSON.stringify(wire))).toThrow();
    }
    expect(await repo.getCardioLogs('2027-01-01', '2027-01-10')).toHaveLength(1);

    const meal: MealLog = {
      id: 'm-1',
      date: '2027-01-04',
      logged_at: '2027-01-04T12:30:00Z',
      nome_refeicao: 'Almoço',
      carboidrato_g: 90,
      fibras_g: 12,
      proteina_g: 45,
      gordura_g: 18,
      calorias_kcal: 702,
      origem_registro: 'manual',
      confianca_ia: null,
      itens: [],
    };
    await repo.saveMealLog(meal);
    expect(await repo.getMealLogs('2027-01-04', '2027-01-04')).toHaveLength(1);

    const fav: MealFavorite = {
      id: 'fav-1',
      nome_refeicao: 'Café da manhã padrão',
      carboidrato_g: 60,
      fibras_g: 8,
      proteina_g: 30,
      gordura_g: 12,
      calorias_kcal: 468,
      itens: [],
      created_at: '2027-01-04T07:00:00Z',
    };
    await repo.saveMealFavorite(fav);
    expect(await repo.getMealFavorites()).toHaveLength(1);

    const queueItem: PendingAiQueueItem = {
      id: 'q-1',
      type: 'meal_photo',
      target_date: '2027-01-04',
      text_prompt: 'Prato feito',
      image_base64: 'AAAA',
      mime_type: 'image/jpeg',
      status: 'pending',
      error_message: null,
      created_at: '2027-01-04T13:00:00Z',
    };
    await repo.enqueuePendingAiItem(queueItem);
    expect(await repo.getPendingAiQueue()).toHaveLength(1);

    const hydro: HydrationLog = {
      id: 'h-1',
      date: '2027-01-04',
      logged_at: '2027-01-04T10:00:00Z',
      agua_ml: 500,
      modo_registro: 'copos',
    };
    await repo.saveHydrationLog(hydro);
    expect(await repo.getHydrationLogs('2027-01-04', '2027-01-04')).toHaveLength(1);

    // Sleep & Checkin upsert uniquely per date
    const sleep1: SleepLog = {
      id: 'sl-1',
      date: '2027-01-04',
      horas_sono: 7.5,
      qualidade_sono: 4,
      observacao: null,
    };
    const sleep1Updated: SleepLog = {
      id: 'sl-2',
      date: '2027-01-04',
      horas_sono: 8.0,
      qualidade_sono: 5,
      observacao: 'Corrigido',
    };
    await repo.saveSleepLog(sleep1);
    await repo.saveSleepLog(sleep1Updated);
    const sleeps = await repo.getSleepLogs();
    expect(sleeps).toHaveLength(1);
    expect(sleeps[0].horas_sono).toBe(8.0);

    const checkin: DailyCheckinLog = {
      id: 'dc-1',
      date: '2027-01-04',
      fadiga_1_5: 2,
      nota_excecao_tipo: 'nenhuma',
      nota_excecao_texto: null,
      creatina_tomada: true,
      peso_jejum_kg: 70.1,
      cintura_cm: 72,
      ...Object.fromEntries(extraKeys.map((k,i)=>[k,30.5+i])),
    };
    await repo.saveDailyCheckin(checkin);
    expect(await repo.getDailyCheckins()).toHaveLength(1);

    await repo.addGamificationEvent({
      id: 'ge-1',
      date: '2027-01-04',
      created_at: '2027-01-04T09:05:00Z',
      category: 'treino',
      xp: 120,
      label: 'Upper A com precisão',
      precision_bonus: true,
    });
    expect(await repo.getGamificationEvents()).toHaveLength(1);

    await repo.saveAvatarInsight({
      id: 'ai-1',
      created_at: '2027-01-04T09:10:00Z',
      source: 'local',
      mood: 'turbo',
      message: 'Excelente precisão de RIR!',
    });
    expect(await repo.getAvatarInsights()).toHaveLength(1);

    await repo.saveProgressPhoto({
      id: 'ph-1',
      date: '2027-01-04',
      taken_at: '2027-01-04T09:12:00Z',
      image_base64: 'AAAA',
      mime_type: 'image/jpeg',
      angle: 'frente',
      note: 'Jejum',
    });
    expect(await repo.getProgressPhotos()).toHaveLength(1);

    await repo.setExerciseDisabled('agachamento_livre', true, 'Teste');
    await repo.saveExerciseExecution({...exec1, encerramento:{tipo:'antecipado',registrado_em:ws.finished_at!}});
    await repo.saveCardioLog({...cardio,distancia_km:3.25,origem_registro:'manual'});
    await repo.saveActiveTimer({kind:'cardio',ref_id:'test',started_at:ws.started_at,paused_at:null,accumulated_paused_ms:0,target_sec:600});
    await repo.saveGamificationState({...await repo.getGamificationState(),total_xp:120,badges:['teste'],last_active_date:ws.date,current_streak_days:1,longest_streak_days:1});
    await repo.saveUserProfile({...profile,modo:'assistente',meta_objetivo:samplePlan.perfil_resumo.meta_objetivo??null});
    localStorage.setItem(keys.avatar,'laser');
    localStorage.setItem(keys.showCalories, 'false');
    localStorage.setItem(keys.appearance,JSON.stringify({color:'Verde',mode:'Escuro',movement:'Ultra'}));
    localStorage.setItem(keys.session,JSON.stringify({date:ws.date,version:1,id:'seg_upper_a'}));
    localStorage.setItem(keys.provider,'chat');
    const proposal={previousPlan:samplePlan,proposedPlan:{...samplePlan,versao:2},triggerEvent:'revisao_periodica',summaryDiffMarkdown:'Mudanças',reportMarkdown:'Relatório'};
    localStorage.setItem(keys.proposal,JSON.stringify(proposal));
    const settings=readSettings();
    const source=await repo.exportSnapshot();
    if(native){
      native.close();
      native=openTestDatabase(path);
    }
    const restarted=native?.repo??new WebHyproRepository({dbName});
    const persisted=await restarted.exportSnapshot();
    for(const key of Object.keys(source) as (keyof typeof source)[]){
      expect(persisted[key],engine+' · '+key).toEqual(source[key]);
    }
    const raw=await exportBackupJson(restarted);
    const parsed=JSON.parse(raw);
    expect(parsed.data).toEqual({
      ...source,
      plan_versions: source.plan_versions.map(row=>({...row,original_json:row.original_json??null})),
      set_logs:source.set_logs.map(row=>({...row,meta_individual:null,observacao_padrao:null,observacao_personalizada:null})),
      daily_checkins:source.daily_checkins.map(row=>({...row,...Object.fromEntries(extraKeys.map(key=>[key,row[key]??null]))})),
      user_profile: {...source.user_profile, preferencias_rotina:null, medidas_iniciais:null},
      active_timer: {...source.active_timer, cardio_meta:null, set_execution:null},
    });
    expect(Object.keys(source)).toHaveLength(19);
    for(const entry of Object.values(source))expect(Array.isArray(entry)?entry.length>0:!!entry).toBe(true);
    expect(parsed.settings).toEqual({accountName:null,monitoring:null,...settings});
    const verify=(data:object,parent:string)=>{
      for(const [name,value] of Object.entries(data)){
        const field=parent+'.'+name;
        const info=parsed.dicionario.campos[field];
        expect(info,field).toMatchObject({nome:name,tipo:expect.stringMatching(/^(boolean|number|integer|string|object|array)$/),referencia:expect.any(String),significado:expect.any(String)});
        if(Array.isArray(value)){
          for(const row of value)if(row&&typeof row==='object')verify(row,field+'[]');
        }else if(value&&typeof value==='object')verify(value,field);
      }
    };
    verify(parsed.data,'data');
    verify(parsed.settings,'settings');
    expect(parsed.dicionario.campos['data.set_logs[].exercise_execution_id'].referencia).toEqual('data.exercise_executions[].id');
    expect(parsed.settings.showCalories).toBe(false);
    // A hidden counter still retains its inputs and computed history.
    expect(parsed.estimated_daily_kcal).toContainEqual(
      expect.objectContaining({date: ws.date, meals: 702, basal: 1670})
    );
    const simple = JSON.parse(await exportBackupJson(restarted, 'simple', '2027-01-06'));
    expect(simple.settings).toBeUndefined();
    expect(simple.estimated_daily_kcal).toEqual(parsed.estimated_daily_kcal);
    vi.stubGlobal('indexedDB',new IDBFactory());
    const folder=mkdtempSync('./.test-gymbay-');
    try{
      for(const key of Object.values(keys))localStorage.removeItem(key);
      const dbName='all-tables';
      await validateAndImportBackupJson(new WebHyproRepository({dbName}),raw);
      expect(readSettings()).toEqual(settings);
      const reopened=new WebHyproRepository({dbName});
      expect(await reopened.exportSnapshot()).toEqual(source);
      const path=folder+'/test.db';
      const sqlite=openTestDatabase(path);
      try{await validateAndImportBackupJson(sqlite.repo,await exportBackupJson(reopened))}finally{sqlite.close()}
      const restored=openTestDatabase(path);
      try{
        expect(await restored.repo.exportSnapshot()).toEqual(source);
        expect(JSON.parse(await exportBackupJson(restored.repo)).data).toEqual(parsed.data);
      }finally{restored.close()}
    }finally{
      vi.unstubAllGlobals();
      for(const key of Object.values(keys))localStorage.removeItem(key);
      rmSync(folder,{recursive:true,force:true});
    }
  });

  it('waits for one persisted IndexedDB snapshot when initial reads run concurrently', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    try {
      const dbName = 'baygym-concurrent-reload';
      const original = new WebHyproRepository({ dbName });
      const hydration: HydrationLog = {
        id: 'persisted-water',
        date: '2027-01-04',
        logged_at: '2027-01-04T10:00:00Z',
        agua_ml: 300,
        modo_registro: 'copos',
      };
      await original.saveHydrationLog(hydration);
      await original.saveGamificationState({
        ...await original.getGamificationState(),
        total_xp: 25,
      });

      const reloaded = new WebHyproRepository({ dbName });
      const [hydrationLogs, gamification, snapshot] = await Promise.all([
        reloaded.getHydrationLogs(),
        reloaded.getGamificationState(),
        reloaded.exportSnapshot(),
      ]);
      expect(hydrationLogs).toEqual([hydration]);
      expect(gamification.total_xp).toBe(25);
      expect(snapshot.hydration_logs).toEqual([hydration]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('round trips the active cardio details with the timer and rejects invalid intensity', async () => {
    const timer: ActiveTimerSnapshot = {
      kind: 'cardio', ref_id: 'test-cardio', started_at: '2027-01-04T08:10:00.000Z',
      paused_at: null, accumulated_paused_ms: 0, target_sec: 1800,
      cardio_meta: { isAlternativo: true, modalidade: 'Bicicleta', intensidade: 'moderada',
        impacto: 'baixo', duracaoMetaMin: 30, prolonging: false },
    };
    await repo.saveActiveTimer(timer);
    const json = await exportBackupJson(repo);
    await repo.clearActiveTimer();
    await validateAndImportBackupJson(repo, json);
    expect(await repo.getActiveTimer()).toEqual(timer);
    const invalid = JSON.parse(json);
    invalid.data.active_timer.cardio_meta.intensidade = 'invalid';
    expect(() => previewBackupImport(JSON.stringify(invalid))).toThrow();
  });

  it('persists and recovers active timer snapshots accurately across reloads', async () => {
    const timer: ActiveTimerSnapshot = {
      kind: 'workout_rest',
      ref_id: 'exec-1:set-2',
      started_at: '2027-01-04T08:10:00.000Z',
      paused_at: null,
      accumulated_paused_ms: 0,
      target_sec: 150,
    };
    await repo.saveActiveTimer(timer);
    const recovered = await repo.getActiveTimer();
    expect(recovered).toEqual(timer);

    const timing = computeElapsedTimerSec(recovered!, '2027-01-04T08:13:00.000Z');
    expect(timing).toEqual({ elapsedSec: 180, remainingSec: 0, exceededSec: 30 });

    await repo.clearActiveTimer();
    expect(await repo.getActiveTimer()).toBeNull();
  });

  it('isolates Gemini API key in secureKeyStore and guarantees ZERO API key leakage in backup exports', async () => {
    const fakeSecretKey = 'AIzaSy_SUPER_SECRET_BYOK_KEY_12345';
    await secureKeyStore.setGeminiApiKey(fakeSecretKey);

    expect(await secureKeyStore.hasGeminiApiKey()).toBe(true);
    expect(await secureKeyStore.getGeminiApiKey()).toBe(fakeSecretKey);
    expect(window.localStorage.getItem(WEB_GEMINI_KEY_STORAGE_KEY)).toBe(fakeSecretKey);

    // Seed repository with plan & workout
    const plan = createValidSamplePlan();
    await repo.savePlanVersion({
      id: 'pv-1',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-04T08:00:00Z',
      next_review_date: '2027-01-24',
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      report_markdown: null,
      summary_diff_markdown: null,
      is_active: true,
    });
    await repo.saveWorkoutSession({
      id: 'ws-1',
      date: '2027-01-04',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: '2027-01-04T08:00:00Z',
      finished_at: '2027-01-04T09:00:00Z',
      tempo_total_treino_min: 60,
      override_type_applied: null,
      status: 'completed',
    });

    const exportedJson = await exportBackupJson(repo);
    expect(exportedJson).not.toContain(fakeSecretKey);
    expect(exportedJson).not.toMatch(/apiKey|gemini_key|api_key|secret/i);

    const parsed = JSON.parse(exportedJson);
    expect(parsed.backup_version).toBe('1.0.0');
    expect(parsed.exported_at).toBeTruthy();

    // Import into a brand new repository atomically
    const targetRepo = new WebHyproRepository({ forceMemory: true });
    const summary = await validateAndImportBackupJson(targetRepo, exportedJson);
    expect(summary).toEqual({
      planVersionsCount: 1,
      workoutsCount: 1,
      daysCount: 1,
      scope: 'complete',
    });
    expect((await targetRepo.getActivePlanVersion())?.version).toBe(1);
    expect(await targetRepo.getWorkoutSessions()).toHaveLength(1);
  });

  it('rejects malformed backup JSON or backups containing forbidden secret keys WITHOUT mutating existing data', async () => {
    // Seed existing data
    await repo.saveWorkoutSession({
      id: 'existing-ws',
      date: '2027-01-05',
      plan_version: 1,
      sessao_id: 'ter_lower_a',
      started_at: '2027-01-05T08:00:00Z',
      finished_at: '2027-01-05T09:00:00Z',
      tempo_total_treino_min: 60,
      override_type_applied: null,
      status: 'completed',
    });

    // 1. Invalid JSON syntax
    await expect(validateAndImportBackupJson(repo, '{not valid json')).rejects.toThrow();

    // 2. Wrong backup_version / missing required tables
    await expect(
      validateAndImportBackupJson(repo, JSON.stringify({ backup_version: '9.9.9', data: {} }))
    ).rejects.toThrow();

    // 3. Backup containing forbidden secret key
    const validExport = JSON.parse(await exportBackupJson(repo));
    validExport.gemini_key = 'AIza_LEAKED';
    await expect(validateAndImportBackupJson(repo, JSON.stringify(validExport))).rejects.toThrow();

    // Existing repository data must remain completely intact!
    const existingSessions = await repo.getWorkoutSessions();
    expect(existingSessions).toHaveLength(1);
    expect(existingSessions[0].id).toBe('existing-ws');
  });
  it('previews a backup without replacing existing logs until restoration', async () => {
    const hydration: HydrationLog = {
      id: 'existing-water',
      date: '2027-01-04',
      logged_at: '2027-01-04T10:00:00Z',
      agua_ml: 300,
      modo_registro: 'copos',
    };
    await repo.saveHydrationLog(hydration);
    const source = new WebHyproRepository({ forceMemory: true });
    const restored = { ...hydration, id: 'restored-water', agua_ml: 500 };
    await source.saveHydrationLog(restored);
    const backup = await exportBackupJson(source);

    expect(previewBackupImport(backup)).toEqual({
      planVersionsCount: 0, workoutsCount: 0, daysCount: 1, scope: 'complete',
    });
    expect(await repo.getHydrationLogs()).toEqual([hydration]);

    await validateAndImportBackupJson(repo, backup);
    expect(await repo.getHydrationLogs()).toEqual([hydration,restored]);
    await validateAndImportBackupJson(repo, backup,'replace');
    expect(await repo.getHydrationLogs()).toEqual([restored]);
  });

  it('rejects invalid, duplicate and nested records before replacing stored data', async () => {
    const hydration: HydrationLog = {
      id: 'existing-water',
      date: '2027-01-04',
      logged_at: '2027-01-04T10:00:00Z',
      agua_ml: 300,
      modo_registro: 'copos',
    };
    await repo.saveHydrationLog(hydration);
    const backup = JSON.parse(await exportBackupJson(repo));
    const invalidRecords = [
      ['hydration_logs', [{ ...hydration, date: 42 }]],
      ['hydration_logs', [hydration, hydration]],
      ['sleep_logs', [null]],
      ['gamification_state', { ...backup.data.gamification_state, badges: [null] }],
    ] as const;

    for (const [table, value] of invalidRecords) {
      const raw = JSON.stringify({ ...backup, data: { ...backup.data, [table]: value } });
      expect(() => previewBackupImport(raw)).toThrow(table);
      await expect(validateAndImportBackupJson(repo, raw)).rejects.toThrow(table);
      expect(await repo.getHydrationLogs()).toEqual([hydration]);
    }
  });

});

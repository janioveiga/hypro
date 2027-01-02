import { describe, expect, it, vi } from 'vitest';
import {
  computeAdaptiveCalibration,
  computeAdaptiveTdee,
  computeAdaptiveWeightTrend,
  computeEmpiricalRirBias,
  computeLocalReadiness,
} from '@/core/engine/adaptiveCalibration';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import {
  WebHyproRepository,
  exportBackupJson,
  runSqliteMigrations,
  validateAndImportBackupJson,
} from '@/core/storage';
import type {
  DailyCheckinLog,
  ExerciseExecutionLog,
  MealLog,
  ProgressPhotoRecord,
  SetLog,
  SleepLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import { createValidSamplePlan } from '../fixtures/samplePlan';

function makeCheckin(date: string, weight: number | null, fatigue: 1 | 2 | 3 | 4 | 5 | null = 2): DailyCheckinLog {
  return {
    id: `dc-${date}`,
    date,
    fadiga_1_5: fatigue,
    nota_excecao_tipo: 'nenhuma',
    nota_excecao_texto: null,
    creatina_tomada: true,
    peso_jejum_kg: weight,
    cintura_cm: null,
  };
}

describe('GymBay 3.30 — Calibração Adaptativa Local & Fotos Offline', () => {
  it('computes hardened EWMA + OLS weight trend, filters MAD outliers, and masks 21d creatine window', () => {
    const baseMs = Date.UTC(2027, 0, 1);
    const checkins: DailyCheckinLog[] = [];
    // 28 days gaining +0.25 kg/week (+0.0357 kg/day), plus 1 huge scale outlier on day 14
    for (let d = 0; d < 28; d += 2) {
      const iso = new Date(baseMs + d * 86_400_000).toISOString().slice(0, 10);
      const trueW = 75 + (d / 7) * 0.25;
      const weight = d === 14 ? trueW + 4.5 : Number(trueW.toFixed(2));
      checkins.push(makeCheckin(iso, weight));
    }

    const trend = computeAdaptiveWeightTrend({
      todayIso: '2027-01-28',
      dailyCheckins: checkins,
      creatineStartDate: null,
    });

    expect(trend.outliersFiltered).toBe(1);
    expect(trend.confidence).toBe('alta');
    expect(trend.weeklySlopeKg).not.toBeNull();
    expect(trend.weeklySlopeKg!).toBeCloseTo(0.25, 1);

    // When creatine started on 2027-01-05, the first 21 days (Jan 5 -> Jan 26) are masked
    const masked = computeAdaptiveWeightTrend({
      todayIso: '2027-01-28',
      dailyCheckins: checkins,
      creatineStartDate: '2027-01-05',
    });
    expect(masked.creatineMaskedCount).toBeGreaterThanOrEqual(8);
    expect(masked.confidence).toBe('insuficiente');
  });

  it('estimates diagnostic Adaptive TDEE gated by >=70% nutrition adherence and never auto-applies calories', () => {
    const plan = createValidSamplePlan();
    const baseMs = Date.UTC(2027, 0, 1);
    const checkins: DailyCheckinLog[] = [];
    const meals: MealLog[] = [];

    for (let d = 0; d < 28; d++) {
      const iso = new Date(baseMs + d * 86_400_000).toISOString().slice(0, 10);
      if (d % 2 === 0) {
        checkins.push(makeCheckin(iso, Number((75 + (d / 7) * 0.25).toFixed(2))));
      }
      // Log 24/28 days (85.7% adherence) at 2775 kcal/day -> with +0.25kg/wk (+275 kcal/d surplus), TDEE ≈ 2500
      if (d < 24) {
        meals.push({
          id: `m-${d}`,
          date: iso,
          logged_at: `${iso}T13:00:00Z`,
          nome_refeicao: 'Dia completo',
          carboidrato_g: 340,
          fibras_g: 35,
          proteina_g: 165,
          gordura_g: 84,
          calorias_kcal: 2775,
          origem_registro: 'manual',
          confianca_ia: null,
          itens: [],
        });
      }
    }

    const weightTrend = computeAdaptiveWeightTrend({
      todayIso: '2027-01-28',
      dailyCheckins: checkins,
    });

    const tdee = computeAdaptiveTdee({
      todayIso: '2027-01-28',
      mealLogs: meals,
      weightTrend,
      activePlan: plan,
    });

    expect(tdee.autoApplied).toBe(false);
    expect(tdee.confidence).toBe('alta');
    expect(tdee.tdeeKcal).not.toBeNull();
    expect(Math.abs(tdee.tdeeKcal! - 2500)).toBeLessThanOrEqual(25);

    // Low adherence (< 70%) must return null diagnostic
    const lowAdh = computeAdaptiveTdee({
      todayIso: '2027-01-28',
      mealLogs: meals.slice(0, 10),
      weightTrend,
      activePlan: plan,
    });
    expect(lowAdh.tdeeKcal).toBeNull();
    expect(lowAdh.confidence).toBe('insuficiente');
  });

  it('detects empirical RIR sandbagging bias from calibration vs working sets', () => {
    const sessions: WorkoutSessionLog[] = [
      {
        id: 'ws-1',
        date: '2027-01-05',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-05T10:00:00Z',
        finished_at: '2027-01-05T10:50:00Z',
        tempo_total_treino_min: 50,
        override_type_applied: null,
        status: 'completed',
      },
      {
        id: 'ws-2',
        date: '2027-01-09',
        plan_version: 1,
        sessao_id: 'A',
        started_at: '2027-01-09T10:00:00Z',
        finished_at: '2027-01-09T10:50:00Z',
        tempo_total_treino_min: 50,
        override_type_applied: null,
        status: 'completed',
      },
    ];
    const execs: ExerciseExecutionLog[] = [
      {
        id: 'e1',
        session_id: 'ws-1',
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
      },
      {
        id: 'e2',
        session_id: 'ws-2',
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
      },
    ];

    const baseSet: Omit<SetLog, 'id' | 'exercise_execution_id' | 'set_index' | 'tipo_serie' | 'reps_feitas' | 'rir_real'> = {
      status_serie: 'concluida',
      carga_kg: 80,
      amplitude_rom: 'completa',
      fadiga_alta_serie: false,
      dor_0_10: 0,
      red_flags: [],
      tempo_execucao_serie_seg: 40,
      descanso_real_seg: 120,
      started_at: '2027-01-05T10:10:00Z',
      finished_at: '2027-01-05T10:10:40Z',
    };

    // Working sets logged as 8 reps @ RIR 2 (implied max 10 reps),
    // but calibration sets reached 12 reps @ RIR 0 -> user left +2 reps more in reserve!
    const sets: SetLog[] = [
      { ...baseSet, id: 's1', exercise_execution_id: 'e1', set_index: 1, tipo_serie: 'trabalho', reps_feitas: 8, rir_real: 2 },
      { ...baseSet, id: 's2', exercise_execution_id: 'e1', set_index: 2, tipo_serie: 'calibracao', reps_feitas: 12, rir_real: 0 },
      { ...baseSet, id: 's3', exercise_execution_id: 'e2', set_index: 1, tipo_serie: 'trabalho', reps_feitas: 8, rir_real: 2 },
      { ...baseSet, id: 's4', exercise_execution_id: 'e2', set_index: 2, tipo_serie: 'calibracao', reps_feitas: 12, rir_real: 0 },
    ];

    const rir = computeEmpiricalRirBias({
      workoutSessions: sessions,
      exerciseExecutions: execs,
      setLogs: sets,
    });
    expect(rir.samplesCount).toBe(2);
    expect(rir.status).toBe('subestimando_esforco');
    expect(rir.estimatedBiasRir!).toBeGreaterThanOrEqual(1.5);
  });

  it('triggers reactive deload recommendation when 7d readiness drops below 45', () => {
    const sleepLogs: SleepLog[] = Array.from({ length: 5 }, (_, i) => ({
      id: `sl-${i}`,
      date: `2027-01-${String(6 + i).padStart(2, '0')}`,
      horas_sono: 5.2,
      qualidade_sono: 2,
      observacao: null,
    }));
    const checkins = Array.from({ length: 5 }, (_, i) =>
      makeCheckin(`2027-01-${String(6 + i).padStart(2, '0')}`, null, 5)
    );

    const readiness = computeLocalReadiness({
      todayIso: '2027-01-10',
      sleepLogs,
      dailyCheckins: checkins,
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      hasPainWarning: true,
    });

    expect(readiness.score).toBeLessThan(45);
    expect(readiness.level).toBe('baixa');
    expect(readiness.recommendReactiveDeload).toBe(true);
  });

  it('persists progress_photos locally, includes in complete backup, excludes from simple backup & reviewPacket, and migrates SQLite to v3', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    const plan = createValidSamplePlan();
    await repo.savePlanVersion({
      id: 'pv-1',
      version: 1,
      schema_version: '1.1.0',
      created_at: '2027-01-01T00:00:00Z',
      next_review_date: '2027-01-21',
      trigger_event: 'planejamento_inicial',
      plan_json: JSON.stringify(plan),
      report_markdown: null,
      summary_diff_markdown: null,
      is_active: true,
    });

    const photo: ProgressPhotoRecord = {
      id: 'ph-1',
      date: '2027-01-10',
      taken_at: '2027-01-10T08:00:00Z',
      image_base64: 'AAAA',
      mime_type: 'image/jpeg',
      angle: 'frente',
      note: 'Jejum',
    };
    await repo.saveProgressPhoto(photo);
    expect(await repo.getProgressPhotos()).toEqual([photo]);

    // Complete backup preserves progress_photos
    const completeJson = await exportBackupJson(repo, 'complete', '2027-01-10');
    const restoredComplete = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(restoredComplete, completeJson);
    expect(await restoredComplete.getProgressPhotos()).toEqual([photo]);

    // Simple 20d backup excludes heavy progress_photos
    const simpleJson = await exportBackupJson(repo, 'simple', '2027-01-10');
    const parsedSimple = JSON.parse(simpleJson);
    expect(parsedSimple.data.progress_photos).toEqual([]);

    // Legacy backup without progress_photos property still imports cleanly
    const legacyObj = JSON.parse(completeJson);
    delete legacyObj.data.progress_photos;
    const restoredLegacy = new WebHyproRepository({ forceMemory: true });
    await validateAndImportBackupJson(restoredLegacy, JSON.stringify(legacyObj));
    expect(await restoredLegacy.getProgressPhotos()).toEqual([]);

    // Review packet includes calibracao_adaptativa_local and strips progress_photos
    const snap = await repo.exportSnapshot();
    const packet = createReviewPacket(snap, '2027-01-10');
    expect(packet.dados_completos.progress_photos).toEqual([]);
    expect(packet.calibracao_adaptativa_local).toBeDefined();
    expect(typeof packet.calibracao_adaptativa_local.prontidao_score_0_100).toBe('number');

    // SQLite migration v3 creates progress_photos table
    const executed: string[] = [];
    const mockDb = {
      query: vi.fn().mockResolvedValue({ values: [{ user_version: 2 }] }),
      execute: vi.fn(async (sql: string) => {
        executed.push(sql);
        return { changes: { changes: 0 } };
      }),
    };
    const version = await runSqliteMigrations(mockDb as never);
    expect(version).toBe(3);
    expect(executed.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS progress_photos'))).toBe(true);
    expect(executed.some((sql) => sql.includes('PRAGMA user_version = 3'))).toBe(true);

    // Master report helper works cleanly on empty optional weight
    const emptyReport = computeAdaptiveCalibration({
      todayIso: '2027-01-10',
      activePlan: plan,
      workoutSessions: [],
      exerciseExecutions: [],
      setLogs: [],
      mealLogs: [],
      sleepLogs: [],
      dailyCheckins: [],
    });
    expect(emptyReport.weight.latestRawKg).toBeNull();
    expect(emptyReport.tdee.autoApplied).toBe(false);
  });
});

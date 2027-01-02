import { computeE1rmAdjustedRir } from './metricsEngine';
import type {
  DailyCheckinLog,
  ExerciseExecutionLog,
  MealLog,
  SetLog,
  SleepLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import type { PlanoAtivo } from '@/core/types/protocol';

export type CalibrationConfidence = 'alta' | 'media' | 'baixa' | 'insuficiente';

export interface WeightCurvePoint {
  date: string;
  rawKg: number;
  ewmaKg: number;
  isOutlier: boolean;
  isCreatineMasked: boolean;
}

export interface AdaptiveWeightTrend {
  points: WeightCurvePoint[];
  latestRawKg: number | null;
  latestEwmaKg: number | null;
  /** Hardened OLS slope in kg/week, or null when insufficient data */
  weeklySlopeKg: number | null;
  validWeighInsCount: number;
  spanDays: number;
  outliersFiltered: number;
  creatineMaskedCount: number;
  confidence: CalibrationConfidence;
  reason: string;
}

export interface AdaptiveTdeeEstimate {
  /** Diagnostic TDEE estimate (kcal/day) — NEVER auto-mutates plan calories */
  tdeeKcal: number | null;
  avgIntakeKcal: number | null;
  weeklySlopeKg: number | null;
  nutritionDaysLogged: number;
  nutritionAdherencePct: number;
  planTargetKcal: number | null;
  deltaVsPlanKcal: number | null;
  confidence: CalibrationConfidence;
  autoApplied: false;
  reason: string;
}

export interface EmpiricalRirCalibration {
  samplesCount: number;
  /** Positive means user leaves more reps in reserve than reported (sandbagging); negative means under-reporting fatigue */
  estimatedBiasRir: number | null;
  status: 'alinhado' | 'subestimando_esforco' | 'superestimando_esforco' | 'insuficiente';
  summary: string;
}

export interface LocalReadinessDiagnostic {
  /** 0 (exhausted) to 100 (fresh / ready to push) */
  score: number;
  level: 'alta' | 'moderada' | 'baixa';
  signals: string[];
  recommendReactiveDeload: boolean;
  deloadAlreadyActive: boolean;
}

export interface AdaptiveCalibrationReport {
  todayIso: string;
  weight: AdaptiveWeightTrend;
  tdee: AdaptiveTdeeEstimate;
  rir: EmpiricalRirCalibration;
  readiness: LocalReadinessDiagnostic;
}

function dayMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Hardened EWMA + OLS weight trend over optional fasting weigh-ins.
 * - Deduplicates by calendar date
 * - Masks the first 21 days after creatine initiation (acute intracellular water retention)
 * - Flags & excludes MAD outliers from OLS slope
 */
export function computeAdaptiveWeightTrend(params: {
  todayIso: string;
  dailyCheckins: readonly DailyCheckinLog[];
  creatineStartDate?: string | null;
  lookbackDays?: number;
}): AdaptiveWeightTrend {
  const lookback = params.lookbackDays ?? 42;
  const endMs = dayMs(params.todayIso);
  const startMs = endMs - (lookback - 1) * 86_400_000;
  const creatineStartMs = params.creatineStartDate ? dayMs(params.creatineStartDate) : null;
  const creatineMaskEndMs = creatineStartMs !== null ? creatineStartMs + 21 * 86_400_000 : null;

  const byDate = new Map<string, { date: string; ms: number; weight: number }>();
  for (const row of params.dailyCheckins) {
    if (row.peso_jejum_kg === null || !Number.isFinite(row.peso_jejum_kg) || row.peso_jejum_kg <= 0) {
      continue;
    }
    const d = row.date.slice(0, 10);
    const ms = dayMs(d);
    if (ms <= endMs) {
      byDate.set(d, { date: d, ms, weight: row.peso_jejum_kg });
    }
  }

  const allSorted = [...byDate.values()].sort((a, b) => a.ms - b.ms);
  if (allSorted.length === 0) {
    return {
      points: [],
      latestRawKg: null,
      latestEwmaKg: null,
      weeklySlopeKg: null,
      validWeighInsCount: 0,
      spanDays: 0,
      outliersFiltered: 0,
      creatineMaskedCount: 0,
      confidence: 'insuficiente',
      reason: 'Peso em jejum é opcional. Registre ao menos 6 pesagens em 14+ dias para estimar a tendência.',
    };
  }

  // First pass: EWMA (alpha = 0.25) across chronological history
  const alpha = 0.25;
  let ewma = allSorted[0].weight;
  const preliminary = allSorted.map((entry, idx) => {
    ewma = idx === 0 ? entry.weight : alpha * entry.weight + (1 - alpha) * ewma;
    const isCreatineMasked =
      creatineStartMs !== null &&
      creatineMaskEndMs !== null &&
      entry.ms >= creatineStartMs &&
      entry.ms <= creatineMaskEndMs;
    return { ...entry, ewma, isCreatineMasked };
  });

  // Compute MAD of residuals (raw - ewma) to detect scale spikes / outliers
  const residuals = preliminary.map((p) => Math.abs(p.weight - p.ewma));
  const mad = median(residuals) ?? 0;
  const outlierThreshold = Math.max(1.5, mad * 2.8);

  // Recompute hardened EWMA excluding outliers from smoothing drift
  let cleanEwma = preliminary[0].weight;
  const points: WeightCurvePoint[] = preliminary.map((p, idx) => {
    const isOutlier = idx > 0 && Math.abs(p.weight - p.ewma) > outlierThreshold;
    if (idx === 0) {
      cleanEwma = p.weight;
    } else if (!isOutlier) {
      cleanEwma = alpha * p.weight + (1 - alpha) * cleanEwma;
    }
    return {
      date: p.date,
      rawKg: round2(p.weight),
      ewmaKg: round2(cleanEwma),
      isOutlier,
      isCreatineMasked: p.isCreatineMasked,
    };
  });

  // Filter lookback window for OLS slope
  const windowPoints = points.filter((p) => dayMs(p.date) >= startMs && dayMs(p.date) <= endMs);
  const outliersFiltered = windowPoints.filter((p) => p.isOutlier).length;
  const creatineMaskedCount = windowPoints.filter((p) => p.isCreatineMasked).length;
  const cleanForOls = windowPoints.filter((p) => !p.isOutlier && !p.isCreatineMasked);

  const latest = points[points.length - 1];
  if (cleanForOls.length < 6) {
    return {
      points,
      latestRawKg: latest.rawKg,
      latestEwmaKg: latest.ewmaKg,
      weeklySlopeKg: null,
      validWeighInsCount: cleanForOls.length,
      spanDays:
        cleanForOls.length >= 2
          ? Math.round((dayMs(cleanForOls[cleanForOls.length - 1].date) - dayMs(cleanForOls[0].date)) / 86_400_000) + 1
          : cleanForOls.length,
      outliersFiltered,
      creatineMaskedCount,
      confidence: 'insuficiente',
      reason:
        creatineMaskedCount > 0
          ? `Janela inicial de creatina (${creatineMaskedCount} pesagens mascaradas) + menos de 6 pesagens válidas.`
          : `Apenas ${cleanForOls.length} pesagens válidas nos últimos ${lookback} dias (mínimo 6 em 14+ dias).`,
    };
  }

  const firstMs = dayMs(cleanForOls[0].date);
  const lastMs = dayMs(cleanForOls[cleanForOls.length - 1].date);
  const spanDays = Math.round((lastMs - firstMs) / 86_400_000) + 1;

  if (spanDays < 14) {
    return {
      points,
      latestRawKg: latest.rawKg,
      latestEwmaKg: latest.ewmaKg,
      weeklySlopeKg: null,
      validWeighInsCount: cleanForOls.length,
      spanDays,
      outliersFiltered,
      creatineMaskedCount,
      confidence: 'baixa',
      reason: `Intervalo de ${spanDays} dias ainda curto (mínimo 14 dias entre primeira e última pesagem).`,
    };
  }

  const xs = cleanForOls.map((p) => (dayMs(p.date) - firstMs) / 86_400_000);
  const ys = cleanForOls.map((p) => p.rawKg);
  const xBar = xs.reduce((a, b) => a + b, 0) / xs.length;
  const yBar = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - xBar;
    num += dx * (ys[i] - yBar);
    den += dx * dx;
  }

  const weeklySlopeKg = den > 0 ? Math.round(((num / den) * 7) * 1000) / 1000 : null;
  const confidence: CalibrationConfidence =
    cleanForOls.length >= 12 && spanDays >= 22 ? 'alta' : 'media';

  return {
    points,
    latestRawKg: latest.rawKg,
    latestEwmaKg: latest.ewmaKg,
    weeklySlopeKg,
    validWeighInsCount: cleanForOls.length,
    spanDays,
    outliersFiltered,
    creatineMaskedCount,
    confidence,
    reason: `Tendência calculada sobre ${cleanForOls.length} pesagens válidas em ${spanDays} dias (${outliersFiltered} outlier(s) filtrado(s)).`,
  };
}

/**
 * Diagnostic-only Adaptive TDEE Solver:
 *   TDEE_est = avgIntake - (weeklySlopeKg * 7700 / 7)
 * Gated by >= 70% nutrition logging adherence and valid weight slope.
 * NEVER auto-mutates plan calories.
 */
export function computeAdaptiveTdee(params: {
  todayIso: string;
  mealLogs: readonly MealLog[];
  weightTrend: AdaptiveWeightTrend;
  activePlan?: PlanoAtivo | null;
  lookbackDays?: number;
}): AdaptiveTdeeEstimate {
  const lookback = params.lookbackDays ?? 28;
  const endMs = dayMs(params.todayIso);
  const startMs = endMs - (lookback - 1) * 86_400_000;
  const planTargetKcal =
    params.activePlan?.mesociclo_ativo?.metas_diarias_e_por_serie?.nutricao_diaria?.calorias_kcal ?? null;

  const dailyIntake = new Map<string, number>();
  for (const meal of params.mealLogs) {
    const d = meal.date.slice(0, 10);
    const ms = dayMs(d);
    if (ms < startMs || ms > endMs) continue;
    dailyIntake.set(d, (dailyIntake.get(d) ?? 0) + Math.max(0, meal.calorias_kcal));
  }

  const nutritionDaysLogged = dailyIntake.size;
  const nutritionAdherencePct = round1((nutritionDaysLogged / lookback) * 100);
  const avgIntakeKcal =
    nutritionDaysLogged > 0
      ? Math.round([...dailyIntake.values()].reduce((a, b) => a + b, 0) / nutritionDaysLogged)
      : null;

  if (params.weightTrend.weeklySlopeKg === null || params.weightTrend.confidence === 'insuficiente') {
    return {
      tdeeKcal: null,
      avgIntakeKcal,
      weeklySlopeKg: params.weightTrend.weeklySlopeKg,
      nutritionDaysLogged,
      nutritionAdherencePct,
      planTargetKcal,
      deltaVsPlanKcal: null,
      confidence: 'insuficiente',
      autoApplied: false,
      reason: 'Aguardando tendência de peso válida (mínimo 6 pesagens em 14+ dias) para estimar o TDEE.',
    };
  }

  if (nutritionAdherencePct < 70 || avgIntakeKcal === null || avgIntakeKcal < 600) {
    return {
      tdeeKcal: null,
      avgIntakeKcal,
      weeklySlopeKg: params.weightTrend.weeklySlopeKg,
      nutritionDaysLogged,
      nutritionAdherencePct,
      planTargetKcal,
      deltaVsPlanKcal: null,
      confidence: 'insuficiente',
      autoApplied: false,
      reason: `Aderência alimentar de ${nutritionAdherencePct}% nos últimos ${lookback} dias (mínimo 70% para estimar TDEE).`,
    };
  }

  const dailySurplusKcal = (params.weightTrend.weeklySlopeKg * 7700) / 7;
  const rawTdee = Math.round(avgIntakeKcal - dailySurplusKcal);
  const tdeeKcal = Math.max(1000, Math.min(6500, rawTdee));
  const deltaVsPlanKcal = planTargetKcal !== null ? planTargetKcal - tdeeKcal : null;

  const confidence: CalibrationConfidence =
    params.weightTrend.confidence === 'alta' && nutritionAdherencePct >= 85 ? 'alta' : 'media';

  return {
    tdeeKcal,
    avgIntakeKcal,
    weeklySlopeKg: params.weightTrend.weeklySlopeKg,
    nutritionDaysLogged,
    nutritionAdherencePct,
    planTargetKcal,
    deltaVsPlanKcal,
    confidence,
    autoApplied: false,
    reason: `Baseado em ${nutritionDaysLogged}/${lookback} dias de alimentação (${nutritionAdherencePct}%) e tendência de ${params.weightTrend.weeklySlopeKg >= 0 ? '+' : ''}${params.weightTrend.weeklySlopeKg.toFixed(2)} kg/sem.`,
  };
}

/**
 * Empirical RIR Bias Calibration:
 * Compares calibration sets (0-1 RIR) against working sets on the same exercise within +/- 14 days
 * to detect systematic RIR sandbagging or overestimation.
 */
export function computeEmpiricalRirBias(params: {
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
}): EmpiricalRirCalibration {
  const completedSessionDate = new Map<string, number>();
  for (const ws of params.workoutSessions) {
    if (ws.status === 'completed' && ws.override_type_applied !== 'deload') {
      completedSessionDate.set(ws.id, dayMs(ws.date));
    }
  }

  const execMeta = new Map<string, { exId: string; ms: number }>();
  for (const exec of params.exerciseExecutions) {
    if (exec.concluido_direto) continue;
    const ms = completedSessionDate.get(exec.session_id);
    if (ms === undefined) continue;
    execMeta.set(exec.id, {
      exId: exec.substituted_exercicio_id ?? exec.exercicio_id,
      ms,
    });
  }

  const calibByEx = new Map<string, Array<{ ms: number; e1rm: number; carga: number }>>();
  const workByEx = new Map<string, Array<{ ms: number; e1rm: number; carga: number }>>();

  for (const s of params.setLogs) {
    if (
      s.status_serie === 'pulada' ||
      s.carga_kg === null ||
      s.carga_kg <= 0 ||
      s.reps_feitas === null ||
      s.reps_feitas <= 0 ||
      s.rir_real === null
    ) {
      continue;
    }
    const meta = execMeta.get(s.exercise_execution_id);
    if (!meta) continue;
    const e1rm = computeE1rmAdjustedRir(s.carga_kg, s.reps_feitas, s.rir_real);
    if (s.tipo_serie === 'calibracao') {
      const arr = calibByEx.get(meta.exId) ?? [];
      arr.push({ ms: meta.ms, e1rm, carga: s.carga_kg });
      calibByEx.set(meta.exId, arr);
    } else if (s.tipo_serie === 'trabalho') {
      const arr = workByEx.get(meta.exId) ?? [];
      arr.push({ ms: meta.ms, e1rm, carga: s.carga_kg });
      workByEx.set(meta.exId, arr);
    }
  }

  const deltas: number[] = [];
  for (const [exId, calibList] of calibByEx.entries()) {
    const workList = workByEx.get(exId);
    if (!workList || workList.length === 0) continue;

    for (const c of calibList) {
      const nearby = workList.filter((w) => Math.abs(w.ms - c.ms) <= 14 * 86_400_000);
      if (nearby.length === 0) continue;
      const avgWorkE1rm = nearby.reduce((a, b) => a + b.e1rm, 0) / nearby.length;
      const avgCarga = nearby.reduce((a, b) => a + b.carga, 0) / nearby.length;
      if (avgCarga <= 0) continue;
      // Convert e1RM gap (Epley: 1 rep = carga / 30) into equivalent RIR bias
      const biasReps = ((c.e1rm - avgWorkE1rm) * 30) / avgCarga;
      deltas.push(Math.max(-4, Math.min(4, biasReps)));
    }
  }

  if (deltas.length < 2) {
    return {
      samplesCount: deltas.length,
      estimatedBiasRir: null,
      status: 'insuficiente',
      summary: 'Execute ao menos 2 séries de calibração (RIR 0–1) para aferir a precisão do seu RIR percebido.',
    };
  }

  const avgBias = round1(deltas.reduce((a, b) => a + b, 0) / deltas.length);
  if (avgBias >= 0.7) {
    return {
      samplesCount: deltas.length,
      estimatedBiasRir: avgBias,
      status: 'subestimando_esforco',
      summary: `Você tende a deixar ~${avgBias.toFixed(1)} rep a mais na reserva do que registra nas séries de trabalho.`,
    };
  }
  if (avgBias <= -0.7) {
    return {
      samplesCount: deltas.length,
      estimatedBiasRir: avgBias,
      status: 'superestimando_esforco',
      summary: `Suas séries de trabalho estimam ~${Math.abs(avgBias).toFixed(1)} RIR acima da calibração real — atenção à técnica e proximidade da falha.`,
    };
  }

  return {
    samplesCount: deltas.length,
    estimatedBiasRir: avgBias,
    status: 'alinhado',
    summary: `Seu RIR percebido está bem calibrado (desvio médio de ${avgBias >= 0 ? '+' : ''}${avgBias.toFixed(1)} rep em ${deltas.length} comparações).`,
  };
}

/**
 * Local Readiness / Fatigue Score (0–100) + Reactive Deload recommendation.
 */
export function computeLocalReadiness(params: {
  todayIso: string;
  sleepLogs: readonly SleepLog[];
  dailyCheckins: readonly DailyCheckinLog[];
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  activePlan?: PlanoAtivo | null;
  hasPainWarning?: boolean;
}): LocalReadinessDiagnostic {
  const endMs = dayMs(params.todayIso);
  const start7Ms = endMs - 6 * 86_400_000;

  const sleepTargetMin =
    params.activePlan?.mesociclo_ativo?.metas_diarias_e_por_serie?.sono_horas_meta?.min ?? 7;

  const recentSleep = params.sleepLogs.filter((s) => {
    const ms = dayMs(s.date);
    return ms >= start7Ms && ms <= endMs;
  });
  const recentCheckins = params.dailyCheckins.filter((c) => {
    const ms = dayMs(c.date);
    return ms >= start7Ms && ms <= endMs;
  });

  const recentCompletedIds = new Set(
    params.workoutSessions
      .filter((ws) => ws.status === 'completed' && dayMs(ws.date) >= start7Ms && dayMs(ws.date) <= endMs)
      .map((ws) => ws.id)
  );
  const recentExecIds = new Set(
    params.exerciseExecutions
      .filter((e) => recentCompletedIds.has(e.session_id))
      .map((e) => e.id)
  );
  const recentWorkSets = params.setLogs.filter(
    (s) =>
      recentExecIds.has(s.exercise_execution_id) &&
      s.tipo_serie !== 'aquecimento' &&
      s.status_serie !== 'pulada'
  );

  let score = 88;
  const signals: string[] = [];

  if (recentSleep.length > 0) {
    const avgHours = recentSleep.reduce((a, b) => a + b.horas_sono, 0) / recentSleep.length;
    const lowQualDays = recentSleep.filter((s) => s.qualidade_sono <= 2).length;
    if (avgHours < sleepTargetMin - 1) {
      score -= 22;
      signals.push(`Sono médio baixo (${avgHours.toFixed(1)}h vs meta ${sleepTargetMin}h)`);
    } else if (avgHours < sleepTargetMin) {
      score -= 10;
      signals.push(`Sono ligeiramente abaixo da meta (${avgHours.toFixed(1)}h)`);
    }
    if (lowQualDays >= 3) {
      score -= 16;
      signals.push(`${lowQualDays} noites com qualidade de sono baixa nos últimos 7 dias`);
    }
  }

  const fatigueVals = recentCheckins
    .map((c) => c.fadiga_1_5)
    .filter((v): v is 1 | 2 | 3 | 4 | 5 => v !== null);
  const fatigueMedian = median(fatigueVals);
  if (fatigueMedian !== null) {
    if (fatigueMedian >= 4) {
      score -= 25;
      signals.push(`Fadiga percebida elevada (mediana ${fatigueMedian.toFixed(1)}/5)`);
    } else if (fatigueMedian >= 3.5) {
      score -= 12;
      signals.push(`Fadiga moderada-alta (mediana ${fatigueMedian.toFixed(1)}/5)`);
    } else if (fatigueMedian <= 2) {
      score += 6;
    }
  }

  if (recentWorkSets.length >= 4) {
    const highFatigueSets = recentWorkSets.filter(
      (s) => s.fadiga_alta_serie || s.observacao_padrao === 'falha_tecnica'
    ).length;
    const ratio = highFatigueSets / recentWorkSets.length;
    if (ratio >= 0.45) {
      score -= 18;
      signals.push(`${Math.round(ratio * 100)}% das séries com fadiga alta ou perda técnica`);
    } else if (ratio >= 0.25) {
      score -= 8;
      signals.push(`${Math.round(ratio * 100)}% das séries com fadiga alta`);
    }
  }

  if (params.hasPainWarning) {
    score -= 12;
    signals.push('Alerta clínico de dor ativo em pelo menos um exercício');
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const level: LocalReadinessDiagnostic['level'] =
    clamped >= 70 ? 'alta' : clamped >= 45 ? 'moderada' : 'baixa';

  const ov = params.activePlan?.override_temporario;
  const deloadAlreadyActive = Boolean(
    ov?.ativo &&
      ov.tipo === 'deload' &&
      ov.data_inicio &&
      ov.data_fim &&
      params.todayIso.slice(0, 10) >= ov.data_inicio.slice(0, 10) &&
      params.todayIso.slice(0, 10) <= ov.data_fim.slice(0, 10)
  );

  if (signals.length === 0) {
    signals.push('Recuperação estável nos últimos 7 dias — sem sinais de fadiga excessiva.');
  }

  return {
    score: clamped,
    level,
    signals,
    recommendReactiveDeload: clamped < 45 && !deloadAlreadyActive,
    deloadAlreadyActive,
  };
}

export function computeAdaptiveCalibration(params: {
  todayIso: string;
  activePlan?: PlanoAtivo | null;
  creatineStartDate?: string | null;
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  mealLogs: readonly MealLog[];
  sleepLogs: readonly SleepLog[];
  dailyCheckins: readonly DailyCheckinLog[];
  hasPainWarning?: boolean;
}): AdaptiveCalibrationReport {
  const weight = computeAdaptiveWeightTrend({
    todayIso: params.todayIso,
    dailyCheckins: params.dailyCheckins,
    creatineStartDate:
      params.creatineStartDate ?? params.activePlan?.estado_controle?.data_inicio_creatina ?? null,
  });

  const tdee = computeAdaptiveTdee({
    todayIso: params.todayIso,
    mealLogs: params.mealLogs,
    weightTrend: weight,
    activePlan: params.activePlan,
  });

  const rir = computeEmpiricalRirBias({
    workoutSessions: params.workoutSessions,
    exerciseExecutions: params.exerciseExecutions,
    setLogs: params.setLogs,
  });

  const readiness = computeLocalReadiness({
    todayIso: params.todayIso,
    sleepLogs: params.sleepLogs,
    dailyCheckins: params.dailyCheckins,
    workoutSessions: params.workoutSessions,
    exerciseExecutions: params.exerciseExecutions,
    setLogs: params.setLogs,
    activePlan: params.activePlan,
    hasPainWarning: params.hasPainWarning,
  });

  return {
    todayIso: params.todayIso.slice(0, 10),
    weight,
    tdee,
    rir,
    readiness,
  };
}

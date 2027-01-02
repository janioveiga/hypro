import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { AxialLoad, MuscleGroup } from '@/core/types/catalog';
import type {
  ActiveTimerSnapshot,
  CardioLog,
  DailyCheckinLog,
  ExerciseExecutionLog,
  HydrationLog,
  MealLog,
  SetLog,
  SleepLog,
  WorkoutSessionLog,
} from '@/core/types/logs';
import type { PlanoAtivo, PrescribedExercise } from '@/core/types/protocol';

export interface SetProximityTarget {
  repsMin: number;
  repsMax: number;
  rirMin: number;
  rirMax: number;
  restSeg: number;
}

export interface SetProximityResult {
  score: number;
  status: 'na_mosca' | 'quase_la' | 'fora_faixa';
  details: string[];
}

export interface ElapsedTimerResult {
  elapsedSec: number;
  remainingSec: number;
  exceededSec: number;
}

export interface ReviewInputLogs {
  workoutSessions: WorkoutSessionLog[];
  exerciseExecutions: ExerciseExecutionLog[];
  setLogs: SetLog[];
  cardioLogs: CardioLog[];
  mealLogs: MealLog[];
  hydrationLogs: HydrationLog[];
  sleepLogs: SleepLog[];
  dailyCheckins: DailyCheckinLog[];
}

export interface ExerciseSessionE1rmPoint {
  date: string;
  session_id: string;
  max_carga_kg: number;
  e1rm_medio: number;
}

export interface ExerciseReviewAggregate {
  exercicio_id: string;
  sessoes_realizadas: number;
  sessoes_concluido_direto: number;
  sessoes_trocadas: number;
  reordenado_em_sessoes: number;
  reordenado: boolean;
  e1rm_sessoes_incluidas: ExerciseSessionE1rmPoint[];
  e1rm_sessoes_excluidas_salto_carga: number;
  e1rm_variacao_pct: number | null;
  pronto_progressao_dupla: boolean;
  plato_intra_series_detectado: boolean;
  ultima_carga_trabalho_kg: number | null;
}

export interface TrocaPontualSummary {
  date: string;
  session_id: string;
  prescrito_exercicio_id: string;
  executado_exercicio_id: string;
  motivo: string | null;
  series_executadas: number;
}

export interface ReviewAggregates {
  janela: {
    inicio: string;
    fim: string;
    total_dias: number;
  };
  treinos: {
    sessoes_concluidas: number;
    sessoes_esperadas: number;
    aderencia_registro_pct: number;
    aderencia_meta_pct: number | null;
  };
  volume: {
    volume_direto_verificado_por_grupo: Record<string, number>;
    volume_efetivo_verificado_por_grupo: Record<string, number>;
    volume_nao_verificado_series: number;
    volume_nao_verificado_por_grupo: Record<string, number>;
    series_carga_axial_alta: number;
    series_puladas_total: number;
    series_extras_total: number;
  };
  exercicios: Record<string, ExerciseReviewAggregate>;
  trocas_pontuais: TrocaPontualSummary[];
  cardio: {
    cardio_total_min_real: number;
    cardio_tempo_prolongado_min: number;
    cardio_sessoes_prescritas: number;
    cardio_sessoes_alternativas: number;
  };
  nutricao: {
    dias_registrados: number;
    aderencia_registro_pct: number;
    aderencia_meta_pct: number | null;
    media_calorias_kcal: number | null;
    media_proteina_g: number | null;
    media_carboidrato_g: number | null;
    media_gordura_g: number | null;
    media_fibras_g: number | null;
    pct_refeicoes_foto: number | null;
  };
  hidratacao: {
    dias_registrados: number;
    aderencia_registro_pct: number;
    aderencia_meta_pct: number | null;
    media_hidratacao_ml: number | null;
  };
  sono: {
    dias_registrados: number;
    aderencia_registro_pct: number;
    aderencia_meta_pct: number | null;
    media_sono_horas: number | null;
    media_qualidade_sono: number | null;
    dias_qualidade_baixa: number;
    alerta_qualidade_sono_baixa: boolean;
  };
  recuperacao: {
    dias_fadiga_registrados: number;
    mediana_fadiga_1_5: number | null;
    dias_creatina_registrados: number;
    aderencia_creatina_pct: number | null;
    dias_excecao: number;
    pct_dias_excecao: number;
    congelar_revisao_por_excecao: boolean;
  };
  peso: {
    peso_status: 'valido' | 'insuficiente_congelar_calorias';
    tendencia_peso_kg_sem: number | null;
    pesagens_janela_28_40d: number;
  };
}

function parseUtcDayMs(dateIso: string): number {
  const [y, m, d] = dateIso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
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

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Computes RIR-adjusted estimated 1RM: `cargaKg * (1 + (reps + rir) / 30)`.
 */
export function computeE1rmAdjustedRir(cargaKg: number, reps: number, rir: number): number {
  return cargaKg * (1 + (reps + rir) / 30);
}

/**
 * Evaluates real-time proximity of a logged working set against its protocol targets.
 */
export function evaluateSetProximity(
  setLog: Pick<SetLog, 'reps_feitas' | 'rir_real' | 'amplitude_rom' | 'descanso_real_seg'>,
  target: SetProximityTarget
): SetProximityResult {
  let earned = 0;
  let possible = 0;
  const details: string[] = [];

  // 1. Reps
  if (setLog.reps_feitas !== null) {
    possible += 25;
    if (setLog.reps_feitas >= target.repsMin && setLog.reps_feitas <= target.repsMax) {
      earned += 25;
      details.push('Reps na faixa alvo');
    } else if (setLog.reps_feitas >= target.repsMin - 2 && setLog.reps_feitas <= target.repsMax + 2) {
      earned += 15;
      details.push('Reps próximas da faixa');
    } else {
      earned += 5;
      details.push('Reps fora da faixa');
    }
  }

  // 2. RIR
  if (setLog.rir_real !== null) {
    possible += 25;
    if (setLog.rir_real >= target.rirMin && setLog.rir_real <= target.rirMax) {
      earned += 25;
      details.push('RIR calibrado no alvo');
    } else if (Math.abs(setLog.rir_real - target.rirMin) <= 1 || Math.abs(setLog.rir_real - target.rirMax) <= 1) {
      earned += 15;
      details.push('RIR ligeiramente fora do alvo');
    } else {
      details.push('RIR distante do alvo');
    }
  }

  // 3. Amplitude (ROM)
  if (setLog.amplitude_rom !== null) {
    possible += 25;
    if (setLog.amplitude_rom === 'completa') {
      earned += 25;
      details.push('Amplitude completa');
    } else if (setLog.amplitude_rom === 'parcial') {
      earned += 12;
      details.push('Amplitude parcial');
    } else {
      details.push('Amplitude comprometida');
    }
  }

  // 4. Rest (±20% target)
  if (setLog.descanso_real_seg !== null && target.restSeg > 0) {
    possible += 25;
    const ratio = setLog.descanso_real_seg / target.restSeg;
    if (ratio >= 0.8 && ratio <= 1.2) {
      earned += 25;
      details.push('Descanso no alvo (±20%)');
    } else if (ratio >= 0.65 && ratio <= 1.35) {
      earned += 15;
      details.push('Descanso aceitável');
    } else {
      earned += 5;
      details.push('Descanso fora da janela');
    }
  }

  const rawScore = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  const score = setLog.amplitude_rom === 'comprometida' ? Math.min(rawScore, 55) : rawScore;
  const status: SetProximityResult['status'] =
    score >= 85 ? 'na_mosca' : score >= 60 ? 'quase_la' : 'fora_faixa';

  return { score, status, details };
}

/**
 * 100% timestamp-based timer calculation resilient to screen locks, backgrounding, and reloads.
 */
export function computeElapsedTimerSec(timer: ActiveTimerSnapshot, nowIso: string): ElapsedTimerResult {
  const startMs = Date.parse(timer.started_at);
  const effectiveNowMs = timer.paused_at ? Date.parse(timer.paused_at) : Date.parse(nowIso);
  const pausedMs = timer.accumulated_paused_ms || 0;
  const activeMs = Math.max(0, effectiveNowMs - startMs - pausedMs);
  const elapsedSec = Math.floor(activeMs / 1000);
  const remainingSec = Math.max(0, timer.target_sec - elapsedSec);
  const exceededSec = Math.max(0, elapsedSec - timer.target_sec);
  return { elapsedSec, remainingSec, exceededSec };
}

/**
 * Computes active workout elapsed milliseconds from persisted ISO timestamps,
 * discounting both accumulated pauses and any currently open pause.
 */
export function computeWorkoutElapsedMs(
  session: Pick<WorkoutSessionLog, 'started_at' | 'finished_at' | 'paused_at' | 'accumulated_paused_ms'>,
  nowMs: number = Date.now()
): number {
  const startMs = Date.parse(session.started_at);
  if (!Number.isFinite(startMs)) return 0;
  const pausedAtMs = session.paused_at ? Date.parse(session.paused_at) : NaN;
  const finishedAtMs = session.finished_at ? Date.parse(session.finished_at) : NaN;
  let endMs = nowMs;
  if (Number.isFinite(pausedAtMs)) {
    endMs = Number.isFinite(finishedAtMs) ? Math.min(pausedAtMs, finishedAtMs) : pausedAtMs;
  } else if (Number.isFinite(finishedAtMs)) {
    endMs = finishedAtMs;
  }
  const pausedMs = Math.max(0, session.accumulated_paused_ms ?? 0);
  return Math.max(0, endMs - startMs - pausedMs);
}

/**
 * Formats elapsed workout milliseconds as MM:SS under 1 hour or H:MM:SS from 1 hour onward.
 */
export function formatWorkoutClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function resolveExerciseAnatomy(
  exercicioId: string,
  planExercisesById: Map<string, PrescribedExercise>
): { grupo_primario: MuscleGroup | string; grupos_sinergistas: string[]; carga_axial: AxialLoad } {
  const catalogItem = getCatalogExercise(exercicioId);
  if (catalogItem) {
    return {
      grupo_primario: catalogItem.grupo_primario,
      grupos_sinergistas: catalogItem.grupos_sinergistas,
      carga_axial: catalogItem.carga_axial,
    };
  }
  const prescribed = planExercisesById.get(exercicioId);
  if (prescribed) {
    return {
      grupo_primario: prescribed.grupo_primario,
      grupos_sinergistas: prescribed.grupos_sinergistas,
      carga_axial: prescribed.carga_axial,
    };
  }
  return {
    grupo_primario: 'core',
    grupos_sinergistas: [],
    carga_axial: 'baixa',
  };
}

export function hasIntraSetRirPlateau(sets: SetLog[], prescribedRestSeg: number): boolean {
  const ordered = [...sets]
    .filter((s) => s.tipo_serie === 'trabalho')
    .sort((a, b) => a.set_index - b.set_index);

  if (ordered.length < 3) return false;

  let runLength = 0;
  for (let i = 0; i < ordered.length; i++) {
    const cur = ordered[i];
    const prev = i > 0 ? ordered[i - 1] : null;
    const validRir = cur.rir_real !== null && cur.rir_real >= 1 && cur.rir_real <= 2;
    const validData = cur.reps_feitas !== null && cur.carga_kg !== null;
    // The rest taken BEFORE `cur` is recorded on `prev.descanso_real_seg` (fallback to cur if legacy)
    const plannedRest = prev?.meta_individual?.descanso_seg ?? cur.meta_individual?.descanso_seg ?? prescribedRestSeg;
    const precedingRest = prev ? (prev.descanso_real_seg ?? cur.descanso_real_seg) : null;
    const restOk =
      runLength === 0 || plannedRest <= 0 || (precedingRest !== null && precedingRest >= plannedRest * 0.8);

    if (cur.status_serie === 'pulada' || !validRir || !validData || !restOk) {
      runLength = 0;
      continue;
    }

    if (runLength === 0) {
      runLength = 1;
    } else if (prev) {
      if (prev.set_index + 1 === cur.set_index && prev.reps_feitas === cur.reps_feitas && prev.carga_kg === cur.carga_kg) {
        runLength += 1;
        if (runLength >= 3) return true;
      } else {
        runLength = 1;
      }
    }
  }
  return false;
}

export function isDoubleProgressionReady(exec: ExerciseExecutionLog, sets: SetLog[]): boolean {
  if (exec.concluido_direto || exec.substituted_exercicio_id !== null || exec.prescribed_sets <= 0) {
    return false;
  }
  const eligibleCompleted = sets.filter(
    (s) =>
      (s.tipo_serie === 'trabalho' || s.tipo_serie === 'calibracao') &&
      s.status_serie === 'concluida'
  );
  if (!eligibleCompleted.some((s) => s.tipo_serie === 'trabalho')) {
    return false;
  }
  if (eligibleCompleted.length < exec.prescribed_sets) {
    return false;
  }
  // Safety & clinical alignment with loadForecast: block load increase on any pain (>0), red flags, high fatigue, or technical failure
  if (
    eligibleCompleted.some(
      (s) =>
        (s.dor_0_10 !== null && s.dor_0_10 > 0) ||
        (s.red_flags && s.red_flags.length > 0) ||
        s.fadiga_alta_serie ||
        s.observacao_padrao === 'falha_tecnica'
    )
  ) {
    return false;
  }
  return eligibleCompleted.every((s) => {
    const minRir =
      s.tipo_serie === 'calibracao' ? 0 : (s.meta_individual?.rir_alvo ?? exec.prescribed_rir_min);
    return (
      s.reps_feitas !== null &&
      s.reps_feitas >= (s.meta_individual?.reps_alvo ?? exec.prescribed_reps_max) &&
      s.rir_real !== null &&
      s.rir_real >= minRir &&
      s.amplitude_rom === 'completa'
    );
  });
}

/**
 * Computes all deterministic scientific aggregates for Periodic Review
 * and Profile Replanning. Never coerces missing data (`null`) into `0`.
 */
export function computeReviewAggregates(
  plan: PlanoAtivo,
  input: ReviewInputLogs,
  windowStartIso: string,
  windowEndIso: string
): ReviewAggregates {
  const startIso = windowStartIso.slice(0, 10);
  const endIso = windowEndIso.slice(0, 10);
  const startMs = parseUtcDayMs(startIso);
  const endMs = parseUtcDayMs(endIso);
  const totalDias = Math.max(1, Math.floor((endMs - startMs) / 86_400_000) + 1);

  const inWindow = (dateStr: string) => {
    const d = dateStr.slice(0, 10);
    return d >= startIso && d <= endIso;
  };

  // Map prescribed exercises by ID for fallback anatomy lookup
  const planExercisesById = new Map<string, PrescribedExercise>();
  for (const s of plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino) {
    for (const ex of s.exercicios) {
      if (!planExercisesById.has(ex.exercicio_id)) {
        planExercisesById.set(ex.exercicio_id, ex);
      }
    }
  }

  const canonicalGroups = plan.mesociclo_ativo.parametros_fixos_ciclo.grupos_musculares_canonicos;
  const volumeDireto: Record<string, number> = {};
  const volumeEfetivo: Record<string, number> = {};
  const volumeNaoVerificadoPorGrupo: Record<string, number> = {};
  for (const g of canonicalGroups) {
    volumeDireto[g] = 0;
    volumeEfetivo[g] = 0;
    volumeNaoVerificadoPorGrupo[g] = 0;
  }

  let volumeNaoVerificadoTotal = 0;
  let seriesCargaAxialAlta = 0;
  let seriesPuladasTotal = 0;
  let seriesExtrasTotal = 0;

  const sessionsInWindow = input.workoutSessions
    .filter((ws) => inWindow(ws.date) && ws.status === 'completed')
    .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at));

  const sessionMap = new Map(sessionsInWindow.map((ws) => [ws.id, ws]));
  const setsByExecId = new Map<string, SetLog[]>();
  for (const s of input.setLogs) {
    const list = setsByExecId.get(s.exercise_execution_id) ?? [];
    list.push(s);
    setsByExecId.set(s.exercise_execution_id, list);
  }

  const execsByPrescribedId = new Map<
    string,
    Array<{ session: WorkoutSessionLog; exec: ExerciseExecutionLog; sets: SetLog[] }>
  >();
  const trocasPontuais: TrocaPontualSummary[] = [];

  for (const exec of input.exerciseExecutions) {
    const session = sessionMap.get(exec.session_id);
    if (!session) continue;

    const sets = setsByExecId.get(exec.id) ?? [];
    const list = execsByPrescribedId.get(exec.exercicio_id) ?? [];
    list.push({ session, exec, sets });
    execsByPrescribedId.set(exec.exercicio_id, list);

    // Count skipped / extra sets on non-warmup sets
    for (const s of sets) {
      if (s.tipo_serie === 'aquecimento') continue;
      if (s.status_serie === 'pulada') seriesPuladasTotal += 1;
      if (s.status_serie === 'extra') seriesExtrasTotal += 1;
    }

    if (exec.concluido_direto) {
      const executedId = exec.substituted_exercicio_id ?? exec.exercicio_id;
      const anatomy = resolveExerciseAnatomy(executedId, planExercisesById);
      volumeNaoVerificadoTotal += exec.prescribed_sets;
      volumeNaoVerificadoPorGrupo[anatomy.grupo_primario] =
        (volumeNaoVerificadoPorGrupo[anatomy.grupo_primario] ?? 0) + exec.prescribed_sets;
      continue;
    }

    // Verified volume: credit to EXECUTED exercise (handles troca pontual accurately)
    const executedId = exec.substituted_exercicio_id ?? exec.exercicio_id;
    const executedAnatomy = resolveExerciseAnatomy(executedId, planExercisesById);
    const verifiedWorkingSets = sets.filter(
      (s) => s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada'
    );
    const setCount = verifiedWorkingSets.length;

    if (setCount > 0) {
      volumeDireto[executedAnatomy.grupo_primario] =
        (volumeDireto[executedAnatomy.grupo_primario] ?? 0) + setCount;
      volumeEfetivo[executedAnatomy.grupo_primario] =
        (volumeEfetivo[executedAnatomy.grupo_primario] ?? 0) + setCount;

      for (const syn of executedAnatomy.grupos_sinergistas) {
        volumeEfetivo[syn] = (volumeEfetivo[syn] ?? 0) + setCount * 0.5;
      }

      if (executedAnatomy.carga_axial === 'alta') {
        seriesCargaAxialAlta += setCount;
      }
    }

    if (exec.substituted_exercicio_id !== null) {
      trocasPontuais.push({
        date: session.date,
        session_id: session.id,
        prescrito_exercicio_id: exec.exercicio_id,
        executado_exercicio_id: exec.substituted_exercicio_id,
        motivo: exec.substitution_reason,
        series_executadas: setCount,
      });
    }
  }

  // Per-exercise e1RM, post-load-jump exclusion (with linear progression fallback), Double Progression, RIR plateau & reorder metrics
  const exercicios: Record<string, ExerciseReviewAggregate> = {};
  for (const [exercicioId, records] of execsByPrescribedId.entries()) {
    records.sort(
      (a, b) => a.session.date.localeCompare(b.session.date) || a.session.started_at.localeCompare(b.session.started_at)
    );

    let sessoesConcluidoDireto = 0;
    let sessoesTrocadas = 0;
    let reordenadoEmSessoes = 0;
    const e1rmIncluded: ExerciseSessionE1rmPoint[] = [];
    const e1rmAllValid: ExerciseSessionE1rmPoint[] = [];
    let e1rmExcludedJump = 0;
    let prevMaxLoad: number | null = null;
    let consecutivePlateauSessions = 0;
    let maxConsecutivePlateauSessions = 0;
    let lastValidRecord: { exec: ExerciseExecutionLog; sets: SetLog[] } | null = null;
    let ultimaCargaTrabalhoKg: number | null = null;

    for (const rec of records) {
      if (rec.exec.ordem_executada > rec.exec.ordem_prescrita) {
        reordenadoEmSessoes += 1;
      }
      if (rec.exec.concluido_direto) {
        sessoesConcluidoDireto += 1;
        continue;
      }
      if (rec.exec.substituted_exercicio_id !== null) {
        sessoesTrocadas += 1;
        continue;
      }
      // Exclude deload sessions from e1RM trend, last working load, and double progression readiness
      if (rec.session.override_type_applied === 'deload') {
        continue;
      }

      lastValidRecord = { exec: rec.exec, sets: rec.sets };

      // Strict working sets for e1RM
      const validWorkingSets = rec.sets.filter(
        (s) =>
          s.tipo_serie === 'trabalho' &&
          s.status_serie !== 'pulada' &&
          s.carga_kg !== null &&
          s.carga_kg > 0 &&
          s.reps_feitas !== null &&
          s.reps_feitas > 0 &&
          s.rir_real !== null
      );

      if (validWorkingSets.length > 0) {
        const sessionMaxLoad = Math.max(...validWorkingSets.map((s) => s.carga_kg!));
        ultimaCargaTrabalhoKg = sessionMaxLoad;
        const e1rms = validWorkingSets.map((s) => computeE1rmAdjustedRir(s.carga_kg!, s.reps_feitas!, s.rir_real!));
        const e1rmMedio = round2(e1rms.reduce((acc, v) => acc + v, 0) / e1rms.length);
        const point: ExerciseSessionE1rmPoint = {
          date: rec.session.date,
          session_id: rec.session.id,
          max_carga_kg: sessionMaxLoad,
          e1rm_medio: e1rmMedio,
        };
        e1rmAllValid.push(point);

        const isPostLoadJump = prevMaxLoad !== null && sessionMaxLoad > prevMaxLoad;
        prevMaxLoad = sessionMaxLoad;

        if (isPostLoadJump) {
          e1rmExcludedJump += 1;
        } else {
          e1rmIncluded.push(point);
        }
      }

      if (hasIntraSetRirPlateau(rec.sets, rec.exec.prescribed_rest_seg)) {
        consecutivePlateauSessions += 1;
        if (consecutivePlateauSessions > maxConsecutivePlateauSessions) {
          maxConsecutivePlateauSessions = consecutivePlateauSessions;
        }
      } else {
        consecutivePlateauSessions = 0;
      }
    }

    // Preserve linear progression trend when consecutive load increases left <2 non-jump sessions
    const e1rmSeries = e1rmIncluded.length >= 2 ? e1rmIncluded : e1rmAllValid;
    const e1rmVariacaoPct =
      e1rmSeries.length >= 2
        ? round2(
            ((e1rmSeries[e1rmSeries.length - 1].e1rm_medio - e1rmSeries[0].e1rm_medio) /
              e1rmSeries[0].e1rm_medio) *
              100
          )
        : null;

    exercicios[exercicioId] = {
      exercicio_id: exercicioId,
      sessoes_realizadas: records.length,
      sessoes_concluido_direto: sessoesConcluidoDireto,
      sessoes_trocadas: sessoesTrocadas,
      reordenado_em_sessoes: reordenadoEmSessoes,
      reordenado: reordenadoEmSessoes > 0,
      e1rm_sessoes_incluidas: e1rmIncluded,
      e1rm_sessoes_excluidas_salto_carga: e1rmExcludedJump,
      e1rm_variacao_pct: e1rmVariacaoPct,
      pronto_progressao_dupla: lastValidRecord
        ? isDoubleProgressionReady(lastValidRecord.exec, lastValidRecord.sets)
        : false,
      plato_intra_series_detectado: maxConsecutivePlateauSessions >= 2,
      ultima_carga_trabalho_kg: ultimaCargaTrabalhoKg,
    };
  }

  // Workout attendance (based on prescribed training days in the plan, never raw availability)
  const scheduledDays = plan.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa.filter(
    (slot) => slot.tipo_dia === 'treino'
  ).length;
  const prescribedPerWeek =
    scheduledDays > 0
      ? scheduledDays
      : plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.length > 0
        ? plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.length
        : plan.perfil_resumo.disponibilidade_dias_semana;
  const expectedWorkouts =
    prescribedPerWeek > 0 ? Math.max(1, Math.round((prescribedPerWeek / 7) * totalDias)) : 0;
  const completedWorkouts = sessionsInWindow.length;
  const workoutRegistroPct =
    expectedWorkouts > 0 ? round2(Math.min(100, (completedWorkouts / expectedWorkouts) * 100)) : 0;

  // Cardio
  const cardioInWindow = input.cardioLogs.filter((c) => inWindow(c.date));
  const cardioTotalSec = cardioInWindow.reduce(
    (acc, c) => acc + Math.max(0, c.duracao_real_seg) + Math.max(0, c.tempo_prolongado_seg),
    0
  );
  const cardioProlongadoSec = cardioInWindow.reduce((acc, c) => acc + Math.max(0, c.tempo_prolongado_seg), 0);
  const cardioPrescritas = cardioInWindow.filter((c) => !c.is_alternativo).length;
  const cardioAlternativas = cardioInWindow.filter((c) => c.is_alternativo).length;

  // Nutrition (grouped by date)
  const mealsInWindow = input.mealLogs.filter((m) => inWindow(m.date));
  const dailyNutritionMap = new Map<
    string,
    { kcal: number; prot: number; carb: number; gord: number; fib: number }
  >();
  for (const m of mealsInWindow) {
    const key = m.date.slice(0, 10);
    const cur = dailyNutritionMap.get(key) ?? { kcal: 0, prot: 0, carb: 0, gord: 0, fib: 0 };
    cur.kcal += m.calorias_kcal;
    cur.prot += m.proteina_g;
    cur.carb += m.carboidrato_g;
    cur.gord += m.gordura_g;
    cur.fib += m.fibras_g;
    dailyNutritionMap.set(key, cur);
  }
  const nutDays = Array.from(dailyNutritionMap.values());
  const nutTarget = plan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria;
  const nutDaysOnTarget = nutDays.filter(
    (d) =>
      d.kcal >= nutTarget.calorias_kcal * 0.9 &&
      d.kcal <= nutTarget.calorias_kcal * 1.1 &&
      d.prot >= nutTarget.proteina_g * 0.9
  ).length;
  const fotoMeals = mealsInWindow.filter((m) => m.origem_registro === 'foto_gemini' || m.origem_registro === 'foto_ia').length;

  // Hydration (grouped by date)
  const hydrationInWindow = input.hydrationLogs.filter((h) => inWindow(h.date));
  const dailyHydrationMap = new Map<string, number>();
  for (const h of hydrationInWindow) {
    const key = h.date.slice(0, 10);
    dailyHydrationMap.set(key, (dailyHydrationMap.get(key) ?? 0) + h.agua_ml);
  }
  const hydroDays = Array.from(dailyHydrationMap.values());
  const hydroTarget = plan.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml;
  const hydroDaysOnTarget = hydroDays.filter((ml) => ml >= hydroTarget).length;

  // Sleep (deduplicated by date, keeping latest entry per day)
  const sleepByDate = new Map<string, SleepLog>();
  for (const s of input.sleepLogs) {
    if (!inWindow(s.date)) continue;
    sleepByDate.set(s.date.slice(0, 10), s);
  }
  const sleepInWindow = Array.from(sleepByDate.values());
  const sleepHours = sleepInWindow.map((s) => s.horas_sono);
  const sleepQualities = sleepInWindow.map((s) => s.qualidade_sono);
  const sleepTargetMin = plan.mesociclo_ativo.metas_diarias_e_por_serie.sono_horas_meta.min;
  const sleepDaysOnTarget = sleepInWindow.filter((s) => s.horas_sono >= sleepTargetMin).length;
  const diasQualidadeBaixa = sleepInWindow.filter((s) => s.qualidade_sono <= 2).length;
  const lowSleepAlertThreshold = Math.min(7, Math.max(3, Math.ceil(totalDias * 0.35)));

  // Daily checkins (deduplicated by date, keeping latest entry per day)
  const checkinByDate = new Map<string, DailyCheckinLog>();
  for (const c of input.dailyCheckins) {
    if (!inWindow(c.date)) continue;
    checkinByDate.set(c.date.slice(0, 10), c);
  }
  const checkinsInWindow = Array.from(checkinByDate.values());
  const fatigueValues = checkinsInWindow
    .map((c) => c.fadiga_1_5)
    .filter((v): v is 1 | 2 | 3 | 4 | 5 => v !== null);
  const creatineEntries = checkinsInWindow.filter((c) => c.creatina_tomada !== null);
  const creatineTaken = creatineEntries.filter((c) => c.creatina_tomada === true).length;
  const exceptionDays = checkinsInWindow.filter((c) => c.nota_excecao_tipo !== 'nenhuma').length;
  const pctDiasExcecao = round2((exceptionDays / totalDias) * 100);

  // Optional OLS weight trend over 28-40d lookback window ending at windowEndIso
  const weightLookbackStartMs = endMs - 39 * 86_400_000;
  const weighInByDate = new Map<string, { dayMs: number; weight: number }>();
  for (const c of input.dailyCheckins) {
    if (c.peso_jejum_kg === null) continue;
    const ms = parseUtcDayMs(c.date);
    if (ms >= weightLookbackStartMs && ms <= endMs) {
      weighInByDate.set(c.date.slice(0, 10), { dayMs: ms, weight: c.peso_jejum_kg });
    }
  }
  const weighIns = Array.from(weighInByDate.values()).sort((a, b) => a.dayMs - b.dayMs);

  let pesoStatus: 'valido' | 'insuficiente_congelar_calorias' = 'insuficiente_congelar_calorias';
  let tendenciaPesoKgSem: number | null = null;

  if (weighIns.length >= 12) {
    const firstMs = weighIns[0].dayMs;
    const lastMs = weighIns[weighIns.length - 1].dayMs;
    const actualSpanDays = (lastMs - firstMs) / 86_400_000 + 1;
    const windowSpanDays = (endMs - firstMs) / 86_400_000 + 1;
    const spanWeeks = Math.max(4, windowSpanDays / 7);
    const avgPerWeek = weighIns.length / spanWeeks;

    if (actualSpanDays >= 22 && windowSpanDays >= 28 && avgPerWeek >= 3) {
      const xs = weighIns.map((p) => (p.dayMs - firstMs) / 86_400_000);
      const ys = weighIns.map((p) => p.weight);
      const xBar = xs.reduce((a, b) => a + b, 0) / xs.length;
      const yBar = ys.reduce((a, b) => a + b, 0) / ys.length;
      let num = 0;
      let den = 0;
      for (let i = 0; i < xs.length; i++) {
        const dx = xs[i] - xBar;
        num += dx * (ys[i] - yBar);
        den += dx * dx;
      }
      if (den > 0) {
        const slopePerDay = num / den;
        tendenciaPesoKgSem = Math.round(slopePerDay * 7 * 1000) / 1000;
        pesoStatus = 'valido';
      }
    }
  }

  return {
    janela: {
      inicio: startIso,
      fim: endIso,
      total_dias: totalDias,
    },
    treinos: {
      sessoes_concluidas: completedWorkouts,
      sessoes_esperadas: expectedWorkouts,
      aderencia_registro_pct: workoutRegistroPct,
      aderencia_meta_pct:
        expectedWorkouts > 0 && completedWorkouts > 0 ? workoutRegistroPct : null,
    },
    volume: {
      volume_direto_verificado_por_grupo: volumeDireto,
      volume_efetivo_verificado_por_grupo: volumeEfetivo,
      volume_nao_verificado_series: volumeNaoVerificadoTotal,
      volume_nao_verificado_por_grupo: volumeNaoVerificadoPorGrupo,
      series_carga_axial_alta: seriesCargaAxialAlta,
      series_puladas_total: seriesPuladasTotal,
      series_extras_total: seriesExtrasTotal,
    },
    exercicios,
    trocas_pontuais: trocasPontuais,
    cardio: {
      cardio_total_min_real: round2(cardioTotalSec / 60),
      cardio_tempo_prolongado_min: round2(cardioProlongadoSec / 60),
      cardio_sessoes_prescritas: cardioPrescritas,
      cardio_sessoes_alternativas: cardioAlternativas,
    },
    nutricao: {
      dias_registrados: nutDays.length,
      aderencia_registro_pct: round2((nutDays.length / totalDias) * 100),
      aderencia_meta_pct: nutDays.length > 0 ? round2((nutDaysOnTarget / nutDays.length) * 100) : null,
      media_calorias_kcal: nutDays.length > 0 ? Math.round(mean(nutDays.map((d) => d.kcal))!) : null,
      media_proteina_g: nutDays.length > 0 ? round2(mean(nutDays.map((d) => d.prot))!) : null,
      media_carboidrato_g: nutDays.length > 0 ? round2(mean(nutDays.map((d) => d.carb))!) : null,
      media_gordura_g: nutDays.length > 0 ? round2(mean(nutDays.map((d) => d.gord))!) : null,
      media_fibras_g: nutDays.length > 0 ? round2(mean(nutDays.map((d) => d.fib))!) : null,
      pct_refeicoes_foto:
        mealsInWindow.length > 0 ? round2((fotoMeals / mealsInWindow.length) * 100) : null,
    },
    hidratacao: {
      dias_registrados: hydroDays.length,
      aderencia_registro_pct: round2((hydroDays.length / totalDias) * 100),
      aderencia_meta_pct: hydroDays.length > 0 ? round2((hydroDaysOnTarget / hydroDays.length) * 100) : null,
      media_hidratacao_ml: hydroDays.length > 0 ? Math.round(mean(hydroDays)!) : null,
    },
    sono: {
      dias_registrados: sleepInWindow.length,
      aderencia_registro_pct: round2((sleepInWindow.length / totalDias) * 100),
      aderencia_meta_pct:
        sleepInWindow.length > 0 ? round2((sleepDaysOnTarget / sleepInWindow.length) * 100) : null,
      media_sono_horas: sleepHours.length > 0 ? round2(mean(sleepHours)!) : null,
      media_qualidade_sono: sleepQualities.length > 0 ? round2(mean(sleepQualities)!) : null,
      dias_qualidade_baixa: diasQualidadeBaixa,
      alerta_qualidade_sono_baixa: diasQualidadeBaixa >= lowSleepAlertThreshold,
    },
    recuperacao: {
      dias_fadiga_registrados: fatigueValues.length,
      mediana_fadiga_1_5: median(fatigueValues),
      dias_creatina_registrados: creatineEntries.length,
      aderencia_creatina_pct:
        creatineEntries.length > 0 ? round2((creatineTaken / creatineEntries.length) * 100) : null,
      dias_excecao: exceptionDays,
      pct_dias_excecao: pctDiasExcecao,
      congelar_revisao_por_excecao: pctDiasExcecao >= 30,
    },
    peso: {
      peso_status: pesoStatus,
      tendencia_peso_kg_sem: tendenciaPesoKgSem,
      pesagens_janela_28_40d: weighIns.length,
    },
  };
}

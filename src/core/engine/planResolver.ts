import type {
  CardioPrescription,
  CreatineSupplement,
  DailyNutritionTarget,
  DayOfWeek,
  MealPlanSlot,
  PlanoAtivo,
  PrescribedExercise,
  TemporaryOverride,
  WarmupSetPrescription,
  WeeklyDynamicTarget,
} from '@/core/types/protocol';
import { resolveExerciseWeeklyDelta } from './schemaValidator';

export interface ResolvedWarmupSet extends WarmupSetPrescription {
  carga_sugerida_kg: number | null;
}

export interface ResolvedExercise extends PrescribedExercise {
  series_alvo: number;
  delta_semanal: number;
  aquecimento_resolvido: ResolvedWarmupSet[];
  ultima_carga_kg: number | null;
  isDisabled: boolean;
}

export interface ResolvedSession {
  sessao_id: string;
  nome: string;
  dia_semana: DayOfWeek;
  duracao_alvo_min: number;
  exercicios: ResolvedExercise[];
}

export interface ResolvedDayPlan {
  dateIso: string;
  dayOfWeek: DayOfWeek;
  tipoDia: 'treino' | 'descanso_cardio' | 'descanso_total';
  weekNumber: number;
  weekMeta: WeeklyDynamicTarget | null;
  incluirCalibracaoRir: boolean;
  overrideActive: boolean;
  overrideAutoReverted: boolean;
  overrideApplied: TemporaryOverride | null;
  session: ResolvedSession | null;
  cardioPrescribedToday: boolean;
  cardioPrescription: CardioPrescription;
  nutrition: DailyNutritionTarget;
  nutritionDayType: 'treino' | 'descanso' | 'padrao';
  mealPlanSlots: MealPlanSlot[];
  hydrationMetaMl: number;
  sleepMeta: { min: number; ideal: number };
  supplements: CreatineSupplement[];
}

const JS_DAY_TO_PT: readonly DayOfWeek[] = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
];

function parseDateIsoUtcMs(dateIso: string): number {
  const [y, m, d] = dateIso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function getDayOfWeekFromIso(dateIso: string): DayOfWeek {
  const utcDate = new Date(parseDateIsoUtcMs(dateIso));
  return JS_DAY_TO_PT[utcDate.getUTCDay()];
}

function parseRirRange(rirText: string | null): { min: number; max: number } | null {
  if (!rirText) return null;
  const matches = rirText.match(/\d+/g);
  if (!matches || matches.length === 0) return null;
  const first = Number(matches[0]);
  const second = matches.length > 1 ? Number(matches[1]) : first;
  return { min: Math.min(first, second), max: Math.max(first, second) };
}

function roundToHalfKg(value: number): number {
  return Math.round(value * 2) / 2;
}

function resolveCardioDays(plan: PlanoAtivo): Set<DayOfWeek> {
  const cardio = plan.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao;
  const result = new Set<DayOfWeek>();

  if (!cardio || cardio.frequencia_semanal <= 0) {
    return result;
  }

  if (Array.isArray(cardio.dias_sugeridos) && cardio.dias_sugeridos.length > 0) {
    for (const day of cardio.dias_sugeridos) {
      result.add(day);
    }
    return result;
  }

  const targetFreq = cardio.frequencia_semanal;
  const schedule = plan.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa ?? [];
  const sessionsById = new Map(
    plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.map((s) => [s.sessao_id, s])
  );

  // 1. Prefer descanso_cardio days
  for (const slot of schedule) {
    if (result.size >= targetFreq) break;
    if (slot.tipo_dia === 'descanso_cardio') {
      result.add(slot.dia_semana);
    }
  }

  // 2. Fill remaining with upper-body training days (avoiding quadriceps / posterior_coxa sessions)
  for (const slot of schedule) {
    if (result.size >= targetFreq) break;
    if (slot.tipo_dia === 'treino' && slot.sessao_id && !result.has(slot.dia_semana)) {
      const session = sessionsById.get(slot.sessao_id);
      const hasLegs = session?.exercicios.some(
        (ex) => ex.grupo_primario === 'quadriceps' || ex.grupo_primario === 'posterior_coxa'
      );
      if (!hasLegs) {
        result.add(slot.dia_semana);
      }
    }
  }

  // 3. Final fallback: any remaining non-selected day in schedule up to frequencia_semanal
  for (const slot of schedule) {
    if (result.size >= targetFreq) break;
    if (!result.has(slot.dia_semana)) {
      result.add(slot.dia_semana);
    }
  }

  return result;
}

/**
 * Resolves the exact training session, weekly dynamic deltas, active temporary override,
 * warmup loads, cardio card visibility, and disabled exercise flags for a specific `YYYY-MM-DD` date.
 * Pure function — NEVER mutates `plan`.
 */
export function resolveDailyPlan(
  plan: PlanoAtivo,
  dateIso: string,
  lastLoadsByExercise: Record<string, number> = {},
  disabledExerciseIds: Set<string> = new Set()
): ResolvedDayPlan {
  const normalizedDate = dateIso.slice(0, 10);
  const dayOfWeek = getDayOfWeekFromIso(normalizedDate);

  const startMs = parseDateIsoUtcMs(plan.data_criacao);
  const targetMs = parseDateIsoUtcMs(normalizedDate);
  const daysDiff = Math.floor((targetMs - startMs) / 86_400_000);
  const duracaoSemanas = Math.max(1, plan.mesociclo_ativo.duracao_semanas);
  const rawWeek = daysDiff < 0 ? 1 : Math.floor(daysDiff / 7) + 1;
  const weekNumber = Math.min(duracaoSemanas, Math.max(1, rawWeek));

  const weekMeta =
    plan.mesociclo_ativo.metas_semanais_dinamicas.find((w) => w.semana_mesociclo === weekNumber) ??
    plan.mesociclo_ativo.metas_semanais_dinamicas[plan.mesociclo_ativo.metas_semanais_dinamicas.length - 1] ??
    null;

  // Evaluate temporary override strictly within [data_inicio, data_fim]
  const ov = plan.override_temporario;
  const hasWindow = Boolean(ov?.ativo && ov.data_inicio && ov.data_fim);
  const inOverrideWindow = hasWindow && normalizedDate >= ov.data_inicio! && normalizedDate <= ov.data_fim!;
  const overrideAutoReverted = Boolean(
    hasWindow && ov.auto_reverter === true && normalizedDate > ov.data_fim!
  );
  const overrideActive = inOverrideWindow;
  const overrideApplied = overrideActive ? { ...ov } : null;
  const overrideRirRange = overrideActive ? parseRirRange(ov.rir_alvo) : null;
  const overrideMultiplier =
    overrideActive && typeof ov.multiplicador_series === 'number' && ov.multiplicador_series > 0
      ? ov.multiplicador_series
      : null;

  const scheduleSlot = plan.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa.find(
    (s) => s.dia_semana === dayOfWeek
  );
  const tipoDia = scheduleSlot?.tipo_dia ?? 'descanso_total';

  const metas = plan.mesociclo_ativo.metas_diarias_e_por_serie;
  const rawSession =
    (scheduleSlot?.sessao_id
      ? metas.sessoes_treino.find((s) => s.sessao_id === scheduleSlot.sessao_id)
      : null) ??
    metas.sessoes_treino.find((s) => s.dia_semana === dayOfWeek) ??
    null;

  const ajustes = weekMeta?.ajustes_series_por_exercicio ?? {};

  const resolvedSession: ResolvedSession | null = rawSession
    ? {
        sessao_id: rawSession.sessao_id,
        nome: rawSession.nome,
        dia_semana: rawSession.dia_semana,
        duracao_alvo_min: rawSession.duracao_alvo_min,
        exercicios: rawSession.exercicios.map((ex) => {
          const delta = resolveExerciseWeeklyDelta(ajustes, rawSession.sessao_id, ex.exercicio_id);
          const weekSets = Math.max(0, ex.series_validas_base + delta);
          const finalSets =
            overrideMultiplier !== null && weekSets > 0
              ? Math.max(1, Math.round(weekSets * overrideMultiplier))
              : weekSets;

          const isDeloadOverride = overrideActive && ov?.tipo === 'deload';
          const rawLastLoad =
            typeof lastLoadsByExercise[ex.exercicio_id] === 'number' && lastLoadsByExercise[ex.exercicio_id] > 0
              ? lastLoadsByExercise[ex.exercicio_id]
              : null;
          const lastLoad =
            rawLastLoad !== null
              ? isDeloadOverride
                ? roundToHalfKg(rawLastLoad * 0.875)
                : rawLastLoad
              : null;

          const aquecimento_resolvido: ResolvedWarmupSet[] = ex.series_aquecimento_sugeridas.map((w) => ({
            ...w,
            carga_sugerida_kg:
              lastLoad !== null ? roundToHalfKg((lastLoad * w.pct_carga_trabalho) / 100) : null,
          }));

          return {
            ...ex,
            // Never repeat a failure or drop prescription on extra weekly sets.
            ...(ex.series_personalizadas && {
              series_personalizadas: ex.series_personalizadas.slice(0, finalSets).map(row => {
                const deloadedLoad =
                  isDeloadOverride && row.carga_alvo_kg !== null
                    ? roundToHalfKg(row.carga_alvo_kg * 0.875)
                    : row.carga_alvo_kg;
                if (!overrideRirRange) {
                  return deloadedLoad !== row.carga_alvo_kg ? { ...row, carga_alvo_kg: deloadedLoad } : row;
                }
                const reserve = Math.min(5, Math.max(overrideRirRange.min, Math.min(overrideRirRange.max, row.rir_alvo)));
                return {
                  ...row,
                  carga_alvo_kg: deloadedLoad,
                  rir_alvo: reserve,
                  tipo_serie: row.tipo_serie === 'ate_falha' && reserve > 0 ? 'trabalho' as const : row.tipo_serie,
                };
              }),
            }),
            series_alvo: finalSets,
            delta_semanal: delta,
            rir_alvo_min: overrideRirRange ? overrideRirRange.min : ex.rir_alvo_min,
            rir_alvo_max: overrideRirRange ? overrideRirRange.max : ex.rir_alvo_max,
            aquecimento_resolvido,
            ultima_carga_kg: lastLoad,
            isDisabled: disabledExerciseIds.has(ex.exercicio_id),
          };
        }),
      }
    : null;

  const cardioDays = resolveCardioDays(plan);
  const baseNutrition = metas.nutricao_diaria;
  const isTrainingDay = tipoDia === 'treino';
  const differentiates = Boolean(
    baseNutrition.diferenciar_dia_treino_descanso && baseNutrition.metas_dia_descanso
  );
  const nutritionDayType: 'treino' | 'descanso' | 'padrao' = differentiates
    ? isTrainingDay
      ? 'treino'
      : 'descanso'
    : 'padrao';
  const nutrition: DailyNutritionTarget =
    differentiates && !isTrainingDay && baseNutrition.metas_dia_descanso
      ? {
          ...baseNutrition,
          calorias_kcal: baseNutrition.metas_dia_descanso.calorias_kcal,
          proteina_g: baseNutrition.metas_dia_descanso.proteina_g,
          carboidrato_g: baseNutrition.metas_dia_descanso.carboidrato_g,
          gordura_g: baseNutrition.metas_dia_descanso.gordura_g,
          fibras_g: baseNutrition.metas_dia_descanso.fibras_g,
        }
      : baseNutrition;

  const mealPlanSlots: MealPlanSlot[] = (baseNutrition.plano_refeicoes ?? []).filter((slot) => {
    const scope = slot.dias_aplicaveis ?? 'todos';
    if (scope === 'todos') return true;
    return isTrainingDay ? scope === 'treino' : scope === 'descanso';
  });

  return {
    dateIso: normalizedDate,
    dayOfWeek,
    tipoDia,
    weekNumber,
    weekMeta,
    incluirCalibracaoRir: Boolean(weekMeta?.incluir_calibracao_rir) && !overrideActive,
    overrideActive,
    overrideAutoReverted,
    overrideApplied,
    session: resolvedSession,
    cardioPrescribedToday: cardioDays.has(dayOfWeek),
    cardioPrescription: metas.cardio_prescricao,
    nutrition,
    nutritionDayType,
    mealPlanSlots,
    hydrationMetaMl: metas.hidratacao_meta_ml,
    sleepMeta: metas.sono_horas_meta,
    supplements: metas.suplementacao_diaria,
  };
}

/**
 * Resolves a specific prescribed session ID against the exact `dateIso` week deltas
 * and active temporary override (without shifting `dateIso` to another weekday).
 */
export function resolvePrescribedSessionForDate(
  plan: PlanoAtivo,
  dateIso: string,
  sessaoId: string,
  lastLoadsByExercise: Record<string, number> = {},
  disabledExerciseIds: Set<string> = new Set()
): ResolvedSession | null {
  const metas = plan.mesociclo_ativo.metas_diarias_e_por_serie;
  const rawSession = metas.sessoes_treino.find((s) => s.sessao_id === sessaoId);
  if (!rawSession) return null;

  const day = resolveDailyPlan(plan, dateIso, lastLoadsByExercise, disabledExerciseIds);
  if (day.session?.sessao_id === sessaoId) {
    return day.session;
  }

  const ajustes = day.weekMeta?.ajustes_series_por_exercicio ?? {};
  const ov = day.overrideApplied;
  const isDeloadOverride = Boolean(ov && ov.tipo === 'deload');
  const overrideRirRange = ov ? parseRirRange(ov.rir_alvo) : null;
  const overrideMultiplier =
    ov && typeof ov.multiplicador_series === 'number' && ov.multiplicador_series > 0
      ? ov.multiplicador_series
      : null;

  return {
    sessao_id: rawSession.sessao_id,
    nome: rawSession.nome,
    dia_semana: rawSession.dia_semana,
    duracao_alvo_min: rawSession.duracao_alvo_min,
    exercicios: rawSession.exercicios.map((ex) => {
      const delta = resolveExerciseWeeklyDelta(ajustes, rawSession.sessao_id, ex.exercicio_id);
      const weekSets = Math.max(0, ex.series_validas_base + delta);
      const finalSets =
        overrideMultiplier !== null && weekSets > 0
          ? Math.max(1, Math.round(weekSets * overrideMultiplier))
          : weekSets;
      const rawLastLoad =
        typeof lastLoadsByExercise[ex.exercicio_id] === 'number' &&
        lastLoadsByExercise[ex.exercicio_id] > 0
          ? lastLoadsByExercise[ex.exercicio_id]
          : null;
      const lastLoad =
        rawLastLoad !== null
          ? isDeloadOverride
            ? roundToHalfKg(rawLastLoad * 0.875)
            : rawLastLoad
          : null;
      const aquecimento_resolvido: ResolvedWarmupSet[] = ex.series_aquecimento_sugeridas.map(
        (w) => ({
          ...w,
          carga_sugerida_kg:
            lastLoad !== null ? roundToHalfKg((lastLoad * w.pct_carga_trabalho) / 100) : null,
        })
      );
      return {
        ...ex,
        ...(ex.series_personalizadas && {
          series_personalizadas: ex.series_personalizadas.slice(0, finalSets).map((row) => {
            const deloadedLoad =
              isDeloadOverride && row.carga_alvo_kg !== null
                ? roundToHalfKg(row.carga_alvo_kg * 0.875)
                : row.carga_alvo_kg;
            if (!overrideRirRange) {
              return deloadedLoad !== row.carga_alvo_kg ? { ...row, carga_alvo_kg: deloadedLoad } : row;
            }
            const reserve = Math.min(
              5,
              Math.max(overrideRirRange.min, Math.min(overrideRirRange.max, row.rir_alvo))
            );
            return {
              ...row,
              carga_alvo_kg: deloadedLoad,
              rir_alvo: reserve,
              tipo_serie:
                row.tipo_serie === 'ate_falha' && reserve > 0
                  ? ('trabalho' as const)
                  : row.tipo_serie,
            };
          }),
        }),
        series_alvo: finalSets,
        delta_semanal: delta,
        rir_alvo_min: overrideRirRange ? overrideRirRange.min : ex.rir_alvo_min,
        rir_alvo_max: overrideRirRange ? overrideRirRange.max : ex.rir_alvo_max,
        aquecimento_resolvido,
        ultima_carga_kg: lastLoad,
        isDisabled: disabledExerciseIds.has(ex.exercicio_id),
      };
    }),
  };
}

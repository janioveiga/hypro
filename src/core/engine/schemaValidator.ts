import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import planSchema from '@/schemas/plano_ativo.schema.json';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { DayOfWeek, PlanoAtivo } from '@/core/types/protocol';

export interface ValidatePlanoOptions {
  enforceCatalog?: boolean;
  disabledExerciseIds?: Set<string>;
}

export interface ValidationResult {
  valid: boolean;
  plan?: PlanoAtivo;
  errors: string[];
}

function compilePlanValidator() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv.compile(planSchema);
}
let validator: ReturnType<typeof compilePlanValidator> | undefined;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Gracefully upgrades a legacy v1.0.0 `plano_ativo.json` into a `v1.1.0`-compatible `PlanoAtivo`
 * without mutating the input object.
 */
export function upgradeV1ToV1_1(raw: unknown): PlanoAtivo {
  if (!isPlainObject(raw)) {
    throw new Error('Plano inválido: esperado objeto JSON.');
  }

  const clone = structuredClone(raw) as Record<string, unknown>;
  clone.schema_version = '1.1.0';
  if (typeof clone.intervalo_revisao_dias !== 'number') {
    clone.intervalo_revisao_dias = null;
    clone.data_proxima_revisao = null;
  }

  const perfil = isPlainObject(clone.perfil_resumo) ? clone.perfil_resumo : {};
  clone.perfil_resumo = perfil;

  // Strip explicitly excluded menstrual cycle fields
  for (const key of Object.keys(perfil)) {
    if (key.startsWith('ciclo_menstrual')) {
      delete perfil[key];
    }
  }

  const meso = isPlainObject(clone.mesociclo_ativo) ? clone.mesociclo_ativo : {};
  const params = isPlainObject(meso.parametros_fixos_ciclo) ? meso.parametros_fixos_ciclo : {};
  const metasDiarias = isPlainObject(meso.metas_diarias_e_por_serie) ? meso.metas_diarias_e_por_serie : {};

  // Infer disponibilidade_dias_semana_lista from dias_semana_mapa (or sessoes_treino fallback)
  if (
    !Array.isArray(perfil.disponibilidade_dias_semana_lista) ||
    perfil.disponibilidade_dias_semana_lista.length === 0
  ) {
    const inferredDays: DayOfWeek[] = [];
    if (Array.isArray(params.dias_semana_mapa)) {
      for (const slot of params.dias_semana_mapa) {
        if (
          isPlainObject(slot) &&
          slot.tipo_dia === 'treino' &&
          typeof slot.dia_semana === 'string' &&
          !inferredDays.includes(slot.dia_semana as DayOfWeek)
        ) {
          inferredDays.push(slot.dia_semana as DayOfWeek);
        }
      }
    }
    if (inferredDays.length === 0 && Array.isArray(metasDiarias.sessoes_treino)) {
      for (const sessao of metasDiarias.sessoes_treino) {
        if (
          isPlainObject(sessao) &&
          typeof sessao.dia_semana === 'string' &&
          !inferredDays.includes(sessao.dia_semana as DayOfWeek)
        ) {
          inferredDays.push(sessao.dia_semana as DayOfWeek);
        }
      }
    }
    perfil.disponibilidade_dias_semana_lista = inferredDays;
  }

  // Hydration default: max(2000, round(((peso ?? 65) * 35 + 500) / 100) * 100)
  if (typeof metasDiarias.hidratacao_meta_ml !== 'number') {
    const peso = typeof perfil.peso_referencia_kg === 'number' ? perfil.peso_referencia_kg : 65;
    metasDiarias.hidratacao_meta_ml = Math.max(2000, Math.round((peso * 35 + 500) / 100) * 100);
  }

  // Fiber default: max(20, round((kcal / 1000) * 14))
  if (isPlainObject(metasDiarias.nutricao_diaria)) {
    const nutricao = metasDiarias.nutricao_diaria;
    if (typeof nutricao.fibras_g !== 'number') {
      const kcal = typeof nutricao.calorias_kcal === 'number' ? nutricao.calorias_kcal : 2000;
      nutricao.fibras_g = Math.max(20, Math.round((kcal / 1000) * 14));
    }
  }

  // Restrict suplementacao_diaria strictly to Creatina Monohidratada (max 1 item, clean properties)
  if (Array.isArray(metasDiarias.suplementacao_diaria)) {
    const creatinaEntry = metasDiarias.suplementacao_diaria.find(
      (item) => isPlainObject(item) && typeof item.nome === 'string' && item.nome.toLowerCase().includes('creatina')
    );
    if (isPlainObject(creatinaEntry)) {
      metasDiarias.suplementacao_diaria = [
        {
          nome: 'Creatina Monohidratada',
          dose: typeof creatinaEntry.dose === 'string' ? creatinaEntry.dose : '3-5 g/dia',
          frequencia: typeof creatinaEntry.frequencia === 'string' ? creatinaEntry.frequencia : 'diaria',
          observacao: typeof creatinaEntry.observacao === 'string' ? creatinaEntry.observacao : 'Uso contínuo diário.',
        },
      ];
    } else {
      metasDiarias.suplementacao_diaria = [];
    }
  }

  return clone as unknown as PlanoAtivo;
}

/**
 * Resolves the weekly set delta for an exercise occurrence, prioritizing composite
 * `<sessao_id>:<exercicio_id>` keys before bare `<exercicio_id>` keys.
 */
export function resolveExerciseWeeklyDelta(
  ajustes: Record<string, number>,
  sessaoId: string,
  exercicioId: string
): number {
  const compositeKey = `${sessaoId}:${exercicioId}`;
  if (Object.prototype.hasOwnProperty.call(ajustes, compositeKey)) {
    return ajustes[compositeKey];
  }
  if (Object.prototype.hasOwnProperty.call(ajustes, exercicioId)) {
    return ajustes[exercicioId];
  }
  return 0;
}

/**
 * Validates `raw` against `plano_ativo.schema.json` (Draft 2020-12) AND all scientific/domain invariants.
 */
export function validatePlanoAtivo(raw: unknown, options: ValidatePlanoOptions = {}): ValidationResult {
  const errors: string[] = [];
  const enforceCatalog = options.enforceCatalog !== false;

  const validateSchemaFn = validator ??= compilePlanValidator();
  const schemaValid = validateSchemaFn(raw);
  if (!schemaValid && validateSchemaFn.errors) {
    for (const err of validateSchemaFn.errors) {
      const path = err.instancePath || '/';
      errors.push(`Schema ${path}: ${err.message ?? 'inválido'}`);
    }
  }

  // If root structure is missing critical objects, stop early after reporting schema errors
  if (!schemaValid || !isPlainObject(raw) || !isPlainObject(raw.mesociclo_ativo) || !isPlainObject(raw.perfil_resumo)) {
    return { valid: false, errors };
  }

  const plan = raw as unknown as PlanoAtivo;
  if ((plan.intervalo_revisao_dias === null) !== (plan.data_proxima_revisao === null)) {
    errors.push('O intervalo e a data da próxima revisão devem estar preenchidos ou ambos nulos.');
  }
  const params = plan.mesociclo_ativo.parametros_fixos_ciclo;
  const metasDiarias = plan.mesociclo_ativo.metas_diarias_e_por_serie;
  const semanas = plan.mesociclo_ativo.metas_semanais_dinamicas;

  if (!params || !metasDiarias || !Array.isArray(metasDiarias.sessoes_treino)) {
    return { valid: false, errors };
  }

  const canonicalGroups = new Set<string>(params.grupos_musculares_canonicos ?? []);
  const availableDays = new Set<string>(plan.perfil_resumo.disponibilidade_dias_semana_lista ?? []);
  const durationPerDay = plan.perfil_resumo.duracao_por_dia_min ?? null;

  const blockedIds = new Set<string>(
    (plan.estado_controle?.exercicios_bloqueados ?? []).map((entry) => entry.exercicio_id)
  );
  if (options.disabledExerciseIds) {
    for (const id of options.disabledExerciseIds) {
      blockedIds.add(id);
    }
  }

  // 1. Validate supplement constraint defensively
  const supps = metasDiarias.suplementacao_diaria ?? [];
  if (supps.length > 1) {
    errors.push('suplementacao_diaria deve conter no máximo 1 item (Creatina Monohidratada).');
  }
  for (const supp of supps) {
    if (supp.nome !== 'Creatina Monohidratada') {
      errors.push(`Suplemento não permitido: "${supp.nome}". Apenas "Creatina Monohidratada" é aceito.`);
    }
  }

  // 2. Validate sessions, day availability, duration limits, canonical groups, catalog & blocked IDs
  const baseSumByGroup: Record<string, number> = {};
  for (const g of canonicalGroups) {
    baseSumByGroup[g] = 0;
  }

  for (const sessao of metasDiarias.sessoes_treino) {
    if (!availableDays.has(sessao.dia_semana)) {
      errors.push(
        `Sessão "${sessao.sessao_id}" agendada em "${sessao.dia_semana}", fora de disponibilidade_dias_semana_lista.`
      );
    }

    const dayLimit = durationPerDay?.[sessao.dia_semana];
    if (typeof dayLimit === 'number' && sessao.duracao_alvo_min > dayLimit) {
      errors.push(
        `Sessão "${sessao.sessao_id}" (${sessao.duracao_alvo_min} min) excede duracao_por_dia_min[${sessao.dia_semana}] (${dayLimit} min).`
      );
    }

    for (const ex of sessao.exercicios ?? []) {
      if (!canonicalGroups.has(ex.grupo_primario)) {
        errors.push(
          `Exercício "${ex.exercicio_id}" possui grupo_primario "${ex.grupo_primario}" fora de grupos_musculares_canonicos.`
        );
      } else {
        baseSumByGroup[ex.grupo_primario] = (baseSumByGroup[ex.grupo_primario] ?? 0) + ex.series_validas_base;
      }

      if (enforceCatalog && !getCatalogExercise(ex.exercicio_id)) {
        errors.push(`Exercício "${ex.exercicio_id}" não existe no catálogo fechado canônico (<= 50).`);
      }

      if (blockedIds.has(ex.exercicio_id)) {
        errors.push(
          `Exercício "${ex.exercicio_id}" está bloqueado/desativado e não pode ser prescrito na sessão "${sessao.sessao_id}".`
        );
      }

      if (ex.series_personalizadas) {
        if (ex.series_personalizadas.length !== ex.series_validas_base)
          errors.push('Confira o número de séries individuais de ' + ex.nome + '.');
        if (ex.series_personalizadas.some(set => set.tipo_serie === 'ate_falha' && set.rir_alvo !== 0))
          errors.push('Uma série até a falha tem meta de zero repetições em reserva.');
      }
      if (ex.reps_alvo_min > ex.reps_alvo_max) {
        errors.push(`Exercício "${ex.exercicio_id}" possui reps_alvo_min > reps_alvo_max.`);
      }
      if (ex.rir_alvo_min > ex.rir_alvo_max) {
        errors.push(`Exercício "${ex.exercicio_id}" possui rir_alvo_min > rir_alvo_max.`);
      }
    }
  }

  // 3. Validate base volume_semanal_base_por_grupo exact sums
  const declaredBase = params.volume_semanal_base_por_grupo ?? {};
  const allBaseGroups = new Set<string>([...Object.keys(baseSumByGroup), ...Object.keys(declaredBase)]);
  for (const group of allBaseGroups) {
    const expected = baseSumByGroup[group] ?? 0;
    const declared = declaredBase[group];
    if (declared !== expected) {
      errors.push(
        `volume_semanal_base_por_grupo["${group}"] declarado=${declared ?? 'ausente'}, soma real das sessões=${expected}.`
      );
    }
  }

  // 4. Validate each dynamic week's exact sums per muscle group and total
  if (Array.isArray(semanas)) {
    for (const week of semanas) {
      const weekSumByGroup: Record<string, number> = {};
      for (const g of canonicalGroups) {
        weekSumByGroup[g] = 0;
      }
      let weekTotal = 0;

      const ajustes = week.ajustes_series_por_exercicio ?? {};
      for (const sessao of metasDiarias.sessoes_treino) {
        for (const ex of sessao.exercicios ?? []) {
          const delta = resolveExerciseWeeklyDelta(ajustes, sessao.sessao_id, ex.exercicio_id);
          const effectiveSets = ex.series_validas_base + delta;
          if (effectiveSets < 0) {
            errors.push(
              `Semana ${week.semana_mesociclo}: exercício "${sessao.sessao_id}:${ex.exercicio_id}" resulta em séries negativas (${effectiveSets}).`
            );
          }
          if (canonicalGroups.has(ex.grupo_primario)) {
            weekSumByGroup[ex.grupo_primario] = (weekSumByGroup[ex.grupo_primario] ?? 0) + effectiveSets;
          }
          weekTotal += effectiveSets;
        }
      }

      const declaredWeekGroups = week.volume_semanal_por_grupo ?? {};
      const allWeekGroups = new Set<string>([...Object.keys(weekSumByGroup), ...Object.keys(declaredWeekGroups)]);
      for (const group of allWeekGroups) {
        const expected = weekSumByGroup[group] ?? 0;
        const declared = declaredWeekGroups[group];
        if (declared !== expected) {
          errors.push(
            `Semana ${week.semana_mesociclo} volume_semanal_por_grupo["${group}"] declarado=${declared ?? 'ausente'}, calculado=${expected}.`
          );
        }
      }

      if (week.volume_semanal_total_series_validas !== weekTotal) {
        errors.push(
          `Semana ${week.semana_mesociclo} volume_semanal_total_series_validas declarado=${week.volume_semanal_total_series_validas}, calculado=${weekTotal}.`
        );
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, plan, errors: [] };
}

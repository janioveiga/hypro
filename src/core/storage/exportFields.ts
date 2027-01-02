import {extraKeys} from '../types/measurements';
import type { UserProfile } from '../types/logs';
import {
  DAYS_OF_WEEK,
  type MetaObjetivo,
  type PlanoAtivo,
} from '../types/protocol';
import type { HyproDatabaseSnapshot } from './types';

// Keep intentional privacy exclusions out of the wire format. Do not replace
// falsy numbers, booleans or empty lists with missing values.
const text = (value?: string | null) => (value?.trim() ? value : null);
function goal(meta?: MetaObjetivo | null) {
  return meta == null
    ? null
    : {
        ...meta,
        descricao: text(meta.descricao),
        valor_alvo: meta.valor_alvo ?? null,
        unidade: text(meta.unidade),
        prazo_semanas: meta.prazo_semanas ?? null,
        data_alvo: text(meta.data_alvo),
      };
}

export function profileFields(profile: UserProfile) {
  const times = profile.duracao_por_dia_min;
  return {
    ...profile,
    modo: profile.modo ?? null,
    medidas_iniciais: profile.medidas_iniciais ?? null,
    meta_objetivo: goal(profile.meta_objetivo),
    duracao_por_dia_min:
      times == null
        ? null
        : Object.fromEntries(
            DAYS_OF_WEEK.map((day) => [day, times[day] ?? null]),
          ),
    janela_horario_preferencial: text(profile.janela_horario_preferencial),
    preferencias_rotina: text(profile.preferencias_rotina),
    equipamentos: text(profile.equipamentos),
    data_inicio_creatina: text(profile.data_inicio_creatina),
  };
}

// The protocol has its own schema. Preserve prescriptions and sparse maps.
export function planFields(plan: PlanoAtivo) {
  const p = plan.perfil_resumo;
  if (!p) return plan;
  return {
    ...plan,
    perfil_resumo: {
      ...p,
      meta_objetivo: goal(p.meta_objetivo),
      duracao_por_dia_min: p.duracao_por_dia_min ?? null,
      janela_horario_preferencial: text(p.janela_horario_preferencial),
      peso_referencia_kg: p.peso_referencia_kg ?? null,
      gordura_corporal_estimada_pct: p.gordura_corporal_estimada_pct ?? null,
      altura_cm: p.altura_cm ?? null,
    },
  };
}

export function snapshotFields(data: HyproDatabaseSnapshot) {
  const timer = data.active_timer;
  return {
    ...data,
    user_profile: data.user_profile && profileFields(data.user_profile),
    plan_versions: data.plan_versions.map((row) => {
      let normalized = row.plan_json;
      try {
        normalized = JSON.stringify(planFields(JSON.parse(row.plan_json)));
      } catch {
        // Preserve raw archived string if malformed
      }
      return {
        ...row,
        plan_json: normalized,
      };
    }),
    exercise_executions: data.exercise_executions.map((row) => ({
      ...row,
      encerramento: row.encerramento ?? null,
    })),
    set_logs: data.set_logs.map(row => ({ ...row, meta_individual: row.meta_individual ?? null,
      observacao_padrao: row.observacao_padrao ?? null,
      observacao_personalizada: row.observacao_personalizada ?? null })),
    daily_checkins: data.daily_checkins.map(row=>({
      ...row,...Object.fromEntries(extraKeys.map(key=>[key,row[key]??null])),
    })),
    cardio_logs: data.cardio_logs.map((row) => ({
      ...row,
      origem_registro: row.origem_registro ?? null,
      distancia_km: row.distancia_km ?? null,
    })),
    active_timer: timer && {
      ...timer,
      cardio_meta: timer.cardio_meta ?? null,
      set_execution: timer.set_execution ?? null,
    },
  };
}

// Only translate known wire nulls on the freshly parsed document. All other
// values (including malformed non-nulls) still pass through the strict validator.
export function decodeExportFields(data: unknown) {
  const object = (x: unknown): x is Record<string, unknown> =>
    typeof x === 'object' && x !== null && !Array.isArray(x);
  if (!object(data)) return;
  const removeNull = (row: unknown, key: string) => {
    if (object(row) && row[key] === null) delete row[key];
  };
  if (object(data.user_profile)) {
    for (const key of ['preferencias_rotina', 'equipamentos'])
      if (data.user_profile[key] === null) data.user_profile[key] = '';
    removeNull(data.user_profile, 'modo');
    removeNull(data.user_profile, 'medidas_iniciais');
  }
  if (Array.isArray(data.exercise_executions))
    for (const row of data.exercise_executions) removeNull(row, 'encerramento');
  if (Array.isArray(data.set_logs))
    for (const row of data.set_logs) {
      removeNull(row, 'meta_individual');
      removeNull(row, 'observacao_padrao');
      removeNull(row, 'observacao_personalizada');
    }
  if(Array.isArray(data.daily_checkins))
    for(const row of data.daily_checkins)for(const key of extraKeys)removeNull(row,key);
  if (Array.isArray(data.cardio_logs))
    for (const row of data.cardio_logs) removeNull(row, 'origem_registro');
  removeNull(data.active_timer, 'cardio_meta');
  removeNull(data.active_timer, 'set_execution');
}

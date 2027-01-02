import planSchema from '@/schemas/plano_ativo.schema.json';
import {extraKeys, measurementKeys} from '../types/measurements';
import Ajv, { type AnySchema } from 'ajv';
import { DAYS_OF_WEEK } from '@/core/types/protocol';
import type { HyproDatabaseSnapshot } from './types';

const string = { type: 'string' };
const id = { type: 'string', minLength: 1 };
const number = { type: 'number' };
const boolean = { type: 'boolean' };
const date = { type: 'string', format: 'backup-day' };
const timestamp = { type: 'string', format: 'backup-timestamp' };
const nullable = (schema: AnySchema) => ({ anyOf: [schema, { type: 'null' }] });
const choices = (...values: (string | number)[]) => ({ enum: values });
const list = (items: AnySchema) => ({ type: 'array', items });
function withOptional<T extends { properties: Record<string, AnySchema> }>(
  schema: T, fields: Record<string, AnySchema>,
) {
  return { ...schema, properties: { ...schema.properties, ...fields } };
}
const record = (properties: Record<string, AnySchema>, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
});
const macros = {
  carboidrato_g: number,
  fibras_g: number,
  proteina_g: number,
  gordura_g: number,
  calorias_kcal: number,
};
const mealItems = list(record({ nome: string, porcao_estimada: string, ...macros }));
const rating = choices(1, 2, 3, 4, 5);
const stringOrNull = nullable(string);
const numberOrNull = nullable(number);
const timestampOrNull = nullable(timestamp);

const tables = {
  plan_versions: withOptional(record({
    id,
    version: number,
    schema_version: string,
    created_at: timestamp,
    next_review_date: nullable(date),
    trigger_event: string,
    plan_json: string,
    report_markdown: stringOrNull,
    summary_diff_markdown: stringOrNull,
    is_active: boolean,
  }), { original_json: string }),
  disabled_exercises: record({ exercicio_id: id, motivo: string, disabled_at: timestamp }),
  clinical_flags: record({
    exercicio_id: id,
    status: choices('alerta_amarelo', 'alerta_vermelho', 'liberado_manualmente'),
    updated_at: timestamp,
    note: stringOrNull,
  }),
  workout_sessions: withOptional(
    record({
      id,
      date,
      plan_version: number,
      sessao_id: id,
      started_at: timestamp,
      finished_at: timestampOrNull,
      tempo_total_treino_min: numberOrNull,
      override_type_applied: stringOrNull,
      status: choices('in_progress', 'completed', 'abandoned'),
    }),
    {
      paused_at: timestampOrNull,
      accumulated_paused_ms: { type: 'number', minimum: 0 },
    }
  ),
  exercise_executions: {
    allOf: [
      record({
        id,
        session_id: id,
        exercicio_id: id,
        substituted_exercicio_id: stringOrNull,
        substitution_reason: stringOrNull,
        ordem_prescrita: number,
        ordem_executada: number,
        concluido_direto: boolean,
        prescribed_sets: number,
        prescribed_reps_min: number,
        prescribed_reps_max: number,
        prescribed_rir_min: number,
        prescribed_rir_max: number,
        prescribed_rest_seg: number,
      }),
      // Existing backups have no explicit exercise completion marker.
      record({
        encerramento: record({ tipo: choices('concluido', 'antecipado'), registrado_em: timestamp }),
      }, []),
    ],
  },
  set_logs: withOptional(record({
    id,
    exercise_execution_id: id,
    set_index: number,
    tipo_serie: choices('aquecimento', 'trabalho', 'calibracao', 'drop_set', 'ate_falha'),
    status_serie: choices('concluida', 'pulada', 'extra'),
    carga_kg: numberOrNull,
    reps_feitas: numberOrNull,
    rir_real: numberOrNull,
    tempo_execucao_serie_seg: numberOrNull,
    descanso_real_seg: numberOrNull,
    amplitude_rom: nullable(choices('completa', 'parcial', 'comprometida')),
    fadiga_alta_serie: boolean,
    dor_0_10: numberOrNull,
    red_flags: list(
      choices(
        'dor_subita_estalo',
        'irradiacao_formigamento',
        'inchaco_articular',
        'perda_aguda_forca_rom',
        'dor_noturna'
      )
    ),
    started_at: timestamp,
    finished_at: timestampOrNull,
  }), {
    observacao_padrao: nullable(choices('facil','adequada','dificil','falha_tecnica')),
    observacao_personalizada: stringOrNull,
    meta_individual: planSchema.properties.mesociclo_ativo.properties.metas_diarias_e_por_serie
      .properties.sessoes_treino.items.properties.exercicios.items.properties.series_personalizadas.items,
  }),
  cardio_logs: record({
    id,
    date,
    is_alternativo: boolean,
    origem_registro: choices('manual', 'cronometro'),
    distancia_km: nullable({ type: 'number', exclusiveMinimum: 0 }),
    modalidade: string,
    intensidade: choices('Z2', 'moderada', 'alta'),
    impacto: choices('baixo', 'moderado', 'alto'),
    relacao_treino: choices('antes', 'pos', 'separado_3h+', 'descanso'),
    duracao_meta_min: number,
    duracao_real_seg: number,
    tempo_prolongado_seg: number,
    started_at: timestamp,
    finished_at: timestampOrNull,
  }, [
    'id', 'date', 'is_alternativo', 'modalidade', 'intensidade', 'impacto', 'relacao_treino',
    'duracao_meta_min', 'duracao_real_seg', 'tempo_prolongado_seg', 'started_at', 'finished_at',
  ]),
  meal_logs: withOptional(
    record({
      id,
      date,
      logged_at: timestamp,
      nome_refeicao: string,
      ...macros,
      origem_registro: choices('manual', 'foto_gemini', 'texto_gemini', 'foto_ia', 'texto_ia', 'favorito'),
      confianca_ia: nullable(choices('baixa', 'media', 'alta')),
      itens: mealItems,
    }),
    {
      observacao_curta: stringOrNull,
    }
  ),
  meal_favorites: withOptional(
    record({
      id,
      nome_refeicao: string,
      ...macros,
      itens: mealItems,
      created_at: timestamp,
    }),
    {
      categoria: choices('cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'outro'),
      observacao: stringOrNull,
    }
  ),
  pending_ai_queue: record({
    id,
    type: choices('meal_photo', 'meal_text'),
    target_date: date,
    text_prompt: stringOrNull,
    image_base64: stringOrNull,
    mime_type: stringOrNull,
    status: choices('pending', 'processing', 'failed'),
    error_message: stringOrNull,
    created_at: timestamp,
  }),
  hydration_logs: record({
    id,
    date,
    logged_at: timestamp,
    agua_ml: number,
    modo_registro: choices('copos', 'estimativa_fim_dia'),
  }),
  sleep_logs: record({
    id,
    date,
    horas_sono: number,
    qualidade_sono: rating,
    observacao: stringOrNull,
  }),
  daily_checkins: record({
    id,
    date,
    fadiga_1_5: nullable(rating),
    nota_excecao_tipo: choices('nenhuma', 'doenca', 'viagem', 'semana_atipica', 'outra'),
    nota_excecao_texto: stringOrNull,
    creatina_tomada: nullable(boolean),
    peso_jejum_kg: numberOrNull,
    cintura_cm: numberOrNull,
    ...Object.fromEntries(extraKeys.map(key=>[key,{type:'number',exclusiveMinimum:0}])),
  }, ['id','date','fadiga_1_5','nota_excecao_tipo','nota_excecao_texto','creatina_tomada','peso_jejum_kg','cintura_cm']),
  gamification_events: withOptional(
    record({
      id,
      date,
      created_at: timestamp,
      category: choices('treino', 'cardio', 'macros', 'hidratacao', 'sono', 'autoavaliacao', 'deload'),
      xp: number,
      label: string,
      precision_bonus: boolean,
    }),
    {
      session_id: nullable(id),
      meal_id: nullable(id),
    }
  ),
  avatar_insights: record({
    id,
    created_at: timestamp,
    source: choices('local', 'gemini'),
    mood: choices('turbo', 'pr', 'calibracao', 'deload', 'atencao', 'neutro'),
    message: string,
  }),
  progress_photos: record({
    id,
    date,
    taken_at: timestamp,
    image_base64: string,
    mime_type: string,
    angle: choices('frente', 'lado', 'costas', 'outro'),
    note: stringOrNull,
  }),
} satisfies Record<
  keyof Omit<HyproDatabaseSnapshot, 'user_profile' | 'gamification_state' | 'active_timer'>,
  AnySchema
>;

const singletonRecords = {
  user_profile: nullable(
    withOptional(record({
      id: choices('default'),
      nome: string,
      idade: number,
      sexo: choices('masculino', 'feminino', 'outro'),
      altura_cm: numberOrNull,
      peso_inicial_kg: numberOrNull,
      gordura_corporal_estimada_pct: numberOrNull,
      objetivo_principal: string,
      meta_objetivo: nullable(
        record(
          {
            descricao: stringOrNull,
            valor_alvo: numberOrNull,
            unidade: stringOrNull,
            prazo_semanas: numberOrNull,
            data_alvo: nullable(date),
          },
          []
        )
      ),
      nivel_experiencia: choices('iniciante', 'destreinado_retorno', 'intermediario', 'avancado'),
      disponibilidade_dias_semana_lista: list(choices(...DAYS_OF_WEEK)),
      duracao_sessao_min: record({ min: number, max: number }),
      duracao_por_dia_min: nullable(
        record(Object.fromEntries(DAYS_OF_WEEK.map((day) => [day, numberOrNull])), [])
      ),
      janela_horario_preferencial: stringOrNull,
      equipamentos: string,
      restricoes_movimento: list(string),
      preferencias_rotina: string,
      intervalo_revisao_dias: numberOrNull,
      data_inicio_creatina: nullable(date),
      usa_creatina: boolean,
      modelo_agente_protocolo: string,
      modelo_assistente_rapido: string,
      created_at: timestamp,
      updated_at: timestamp,
    }), {
      modo: choices('manual', 'assistente'),
      medidas_iniciais: record({
        date,
        ...Object.fromEntries(measurementKeys.map(key => [key, nullable({ type: 'number', exclusiveMinimum: 0 })])),
      }),
    })
  ),
  gamification_state: record({
    id: choices('default'),
    total_xp: number,
    level: number,
    current_streak_days: number,
    longest_streak_days: number,
    badges: list(string),
    last_active_date: nullable(date),
  }),
  active_timer: nullable(
    record(
      {
        kind: choices('workout_set', 'workout_rest', 'cardio'),
        ref_id: id,
        started_at: timestamp,
        paused_at: timestampOrNull,
        accumulated_paused_ms: number,
        target_sec: number,
        cardio_meta: record({
          isAlternativo: boolean,
          modalidade: string,
          intensidade: choices('Z2', 'moderada', 'alta'),
          impacto: choices('baixo', 'moderado', 'alto'),
          duracaoMetaMin: { type: 'number', exclusiveMinimum: 0 },
          prolonging: boolean,
        }),
        set_execution: record({
          started_at: timestamp,
          elapsed_sec: { type: 'integer', minimum: 0 },
        }),
      },
      ['kind', 'ref_id', 'started_at', 'paused_at', 'accumulated_paused_ms', 'target_sec']
    )
  ),
};

// Older exports may omit a singleton, but supplied records must conform to the schema.
const datePrefix = /^\d{4}-\d{2}-\d{2}/;
const isValidDay = (value: string) => {
  if (!datePrefix.test(value)) return false;
  const day = value.slice(0, 10);
  const parsed = new Date(`${day}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day;
};
const isValidTimestamp = (value: string) =>
  value[10] === 'T' && isValidDay(value) && Number.isFinite(Date.parse(value));
function compileBackupValidator() {
  const ajv = new Ajv({ ownProperties: true });
  ajv.addFormat('backup-timestamp', isValidTimestamp);
  ajv.addFormat('backup-day', (value) =>
    value.length === 10 ? isValidDay(value) : isValidTimestamp(value)
  );

  return ajv.compile({
    ...recordSchema,
    additionalProperties: false,
  });

}
let validator: ReturnType<typeof compileBackupValidator> | undefined;

type BackupRecords = Omit<HyproDatabaseSnapshot, keyof typeof singletonRecords> &
  Partial<Pick<HyproDatabaseSnapshot, keyof typeof singletonRecords>>;

export function validateBackupRecords(data: unknown): asserts data is BackupRecords {
  const validateRecords = validator ??= compileBackupValidator();
  if (!validateRecords(data)) {
    const error = validateRecords.errors?.[0];
    const path = error?.instancePath || '/';
    throw new Error(`Backup inválido em data${path}: ${error?.message ?? 'registro inválido'}.`);
  }
}

function uniqueKeys<Row>(rows: Row[], keyOf: (row: Row) => string, table: string): Set<string> {
  const keys = new Set(rows.map(keyOf));
  if (keys.size !== rows.length) {
    throw new Error(`Backup inválido: chave duplicada em "${table}".`);
  }
  return keys;
}

export function validateBackupRelationships(snapshot: HyproDatabaseSnapshot): void {
  const recordId = (row: { id: string }) => row.id;
  const exerciseId = (row: { exercicio_id: string }) => row.exercicio_id;
  const recordDay = (row: { date: string }) => row.date.slice(0, 10);
  const sessionIds = uniqueKeys(snapshot.workout_sessions, recordId, 'workout_sessions');
  const executionIds = uniqueKeys(snapshot.exercise_executions, recordId, 'exercise_executions');
  uniqueKeys(snapshot.plan_versions, recordId, 'plan_versions');
  uniqueKeys(snapshot.disabled_exercises, exerciseId, 'disabled_exercises');
  uniqueKeys(snapshot.clinical_flags, exerciseId, 'clinical_flags');
  uniqueKeys(snapshot.set_logs, recordId, 'set_logs');
  for (const set of snapshot.set_logs) {
    const target = set.meta_individual;
    if (target && (target.tipo_serie !== set.tipo_serie ||
        (target.tipo_serie === 'ate_falha' && target.rir_alvo !== 0)))
      throw Error('A meta individual não corresponde ao tipo de série registrado.');
  }
  uniqueKeys(snapshot.cardio_logs, recordId, 'cardio_logs');
  uniqueKeys(snapshot.meal_logs, recordId, 'meal_logs');
  uniqueKeys(snapshot.meal_favorites, recordId, 'meal_favorites');
  uniqueKeys(snapshot.pending_ai_queue, recordId, 'pending_ai_queue');
  uniqueKeys(snapshot.hydration_logs, recordId, 'hydration_logs');
  uniqueKeys(snapshot.sleep_logs, recordDay, 'sleep_logs');
  uniqueKeys(snapshot.daily_checkins, recordDay, 'daily_checkins');
  uniqueKeys(snapshot.gamification_events, recordId, 'gamification_events');
  uniqueKeys(snapshot.avatar_insights, recordId, 'avatar_insights');
  uniqueKeys(snapshot.progress_photos ?? [], recordId, 'progress_photos');

  if (snapshot.plan_versions.filter((plan) => plan.is_active).length > 1) {
    throw new Error('Backup inválido: plan_versions contém mais de um plano ativo.');
  }
  if (snapshot.exercise_executions.some((execution) => !sessionIds.has(execution.session_id))) {
    throw new Error(
      'Backup inválido: exercise_executions contém uma execução sem sessão correspondente.'
    );
  }
  if (snapshot.set_logs.some((set) => !executionIds.has(set.exercise_execution_id))) {
    throw new Error('Backup inválido: set_logs contém uma série sem execução correspondente.');
  }
}

// Used by the export dictionary as well as validation. The dictionary never
// derives the intended type of a missing value from the word "null".
export const recordSchema = record(
  {
    ...Object.fromEntries(Object.entries(tables).map(([name, schema]) => [name, list(schema)])),
    ...singletonRecords,
  },
  Object.keys(tables).filter((name) => name !== 'progress_photos')
);

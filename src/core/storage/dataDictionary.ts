import plan from '@/schemas/plano_ativo.schema.json';
import { recordSchema } from './backupRecords';
import { measurementLabels } from '../types/measurements';

type Schema = {
  type?: string | string[];
  format?: string;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  items?: Schema;
  anyOf?: Schema[];
  allOf?: Schema[];
};
type Field = {
  nome: string;
  tipo: string;
  significado: string;
  referencia: string;
  unidade?: string;
};
const labels: Record<string, string> = {
  ...measurementLabels,
  id: 'Identificador do registro',
  date: 'Dia local do registro',
  started_at: 'Início',
  finished_at: 'Término',
  created_at: 'Criação',
  updated_at: 'Última atualização',
  logged_at: 'Horário do registro',
  paused_at: 'Início da pausa',
  user_profile: 'Perfil e anamnese',
  plan_versions: 'Histórico de planos',
  disabled_exercises: 'Exercícios desativados',
  clinical_flags: 'Alertas clínicos',
  workout_sessions: 'Treinos',
  exercise_executions: 'Exercícios executados',
  set_logs: 'Séries',
  cardio_logs: 'Sessões de cardio',
  meal_logs: 'Refeições',
  meal_favorites: 'Refeições favoritas',
  pending_ai_queue: 'Solicitações pendentes',
  hydration_logs: 'Água ingerida',
  sleep_logs: 'Sono',
  daily_checkins: 'Autoavaliação e medidas',
  gamification_state: 'Progresso e conquistas',
  gamification_events: 'Pontuação por atividade',
  avatar_insights: 'Mensagens do assistente',
  active_timer: 'Cronômetro em andamento',
  session_id: 'Treino ao qual pertence a execução',
  exercise_execution_id: 'Execução à qual pertence a série',
  plan_version: 'Versão interna do plano usado no treino',
  substituted_exercicio_id: 'Exercício que substituiu o prescrito',
  substitution_reason: 'Motivo da troca',
  schema_version: 'Versão do formato do plano',
  version: 'Versão interna do plano',
  is_active: 'Indica o plano vigente',
  plan_json: 'Plano armazenado como texto JSON',
  original_json: 'Arquivo original importado, preservado como texto',
  next_review_date: 'Próxima revisão agendada',
  report_markdown: 'Relatório da revisão',
  summary_diff_markdown: 'Resumo das alterações',
  trigger_event: 'Origem da atualização',
  disabled_at: 'Data da desativação',
  note: 'Observação',
  status: 'Estado do registro',
  override_type_applied: 'Ajuste temporário aplicado',
  set_index: 'Posição da série na execução, incluindo aquecimentos',
  prescribed_sets: 'Séries prescritas',
  prescribed_reps_min: 'Mínimo de repetições',
  prescribed_reps_max: 'Máximo de repetições',
  prescribed_rir_min: 'Mínimo de repetições em reserva',
  prescribed_rir_max: 'Máximo de repetições em reserva',
  prescribed_rest_seg: 'Descanso prescrito',
  rir_real: 'Repetições em reserva informadas',
  reps_feitas: 'Repetições realizadas',
  carga_kg: 'Carga registrada na série',
  amplitude_rom: 'Amplitude de movimento',
  red_flags: 'Sinais de alerta relatados',
  fadiga_1_5: 'Cansaço de 1 a 5',
  dor_0_10: 'Dor de 0 a 10',
  qualidade_sono: 'Qualidade percebida de 1 a 5',
  prazo_semanas: 'Prazo da meta',
  valor_alvo: 'Valor desejado na unidade da meta',
  intervalo_revisao_dias: 'Intervalo escolhido entre revisões',
  type: 'Tipo da solicitação',
  target_date: 'Dia de destino',
  text_prompt: 'Texto enviado',
  image_base64: 'Imagem pendente codificada em Base64',
  mime_type: 'Formato da imagem',
  error_message: 'Mensagem de falha',
  total_xp: 'Pontos de experiência acumulados',
  level: 'Nível',
  current_streak_days: 'Sequência atual',
  longest_streak_days: 'Maior sequência',
  last_active_date: 'Último dia ativo',
  badges: 'Conquistas',
  category: 'Categoria da atividade',
  label: 'Descrição do evento',
  precision_bonus: 'Bônus por precisão',
  source: 'Origem',
  mood: 'Estado do assistente',
  message: 'Mensagem',
  kind: 'Atividade cronometrada',
  ref_id: 'Referência do cronômetro',
  accumulated_paused_ms: 'Tempo acumulado em pausa',
  target_sec: 'Tempo previsto',
  elapsed_sec: 'Tempo decorrido',
  set_execution: 'Duração da série antes do descanso',
  cardio_meta: 'Contexto do cardio ativo',
  isAlternativo: 'Cardio alternativo',
  duracaoMetaMin: 'Duração prevista',
  prolonging: 'Em prorrogação',
  estimated_daily_kcal: 'Estimativas de energia por dia',
  meals: 'Calorias consumidas',
  workout: 'Gasto estimado no treino',
  cardio: 'Cardio',
  basal: 'Gasto basal estimado',
  spent: 'Gasto total estimado',
  balance: 'Ingestão menos gasto estimado',
  needsWeight: 'Falta peso para estimar o gasto',
  partial: 'Estimativa parcial',
  settings: 'Preferências locais',
  showCalories: 'Contador de calorias visível',
  appearance: 'Aparência',
  color: 'Cor de destaque',
  movement: 'Nível de animação',
  mode: 'Tema',
  session: 'Treino selecionado',
  provider: 'Formato da conexão com o assistente',
  proposal: 'Proposta de revisão',
  previousPlan: 'Plano anterior',
  proposedPlan: 'Plano proposto',
  triggerEvent: 'Motivo da revisão',
  reportMarkdown: 'Relatório da revisão',
  summaryDiffMarkdown: 'Resumo das alterações',
  originalJson: 'Arquivo original',
  accountName: 'Nome da conta local',
  scope: 'Abrangência da cópia',
  backup_version: 'Versão do formato da cópia',
  exported_at: 'Data da exportação',
  period: 'Período exportado',
  start: 'Primeiro dia',
  end: 'Último dia',
  min: 'Limite inferior',
  max: 'Limite superior',
  data: 'Registros locais',
  xp: 'Pontos de experiência',
};
const refs: Record<string, string> = {
  session_id: 'workout_sessions[].id',
  exercise_execution_id: 'exercise_executions[].id',
  plan_version: 'plan_versions[].version',
  versao_plano: 'plan_versions[].version',
  sessao_id: 'Sessão prescrita no plano correspondente',
  exercicio_id: 'Catálogo de exercícios · exercicio_id',
  substituted_exercicio_id: 'Catálogo de exercícios · exercicio_id',
  ref_id: 'Execução e posição da série ou identificador do cardio',
  valor_alvo: 'meta_objetivo.unidade',
  plan_json: 'plano_ativo · schema_version',
  original_json: 'plan_versions[].id',
};
function reference(parent: string, key: string) {
  const root = parent.startsWith('data.') ? 'data.' : 'dados_completos.';
  if (
    key === 'session_id' ||
    key === 'exercise_execution_id' ||
    key === 'plan_version' ||
    key === 'versao_plano'
  )
    return root + refs[key];
  if (key === 'valor_alvo') return parent + '.unidade';
  if (key === 'original_json') return parent + '.id';
  if (key === 'exercicio_id' && parent.startsWith('catalogo_')) return parent;
  if (refs[key]) return refs[key];
  if (/\.(daily_checkins|sleep_logs)\[\]$/.test(parent) && key !== 'date')
    return parent + '.date';
  if (parent === 'estimated_daily_kcal[]' && key !== 'date')
    return parent + '.date';
  return parent || 'Arquivo exportado';
}
function unit(path: string, key: string) {
  if (
    path.startsWith('estimated_daily_kcal[].') &&
    ['meals', 'workout', 'cardio', 'basal', 'spent', 'balance'].includes(key)
  )
    return 'kcal';
  if (key === 'e1rm_medio') return 'kg';
  if (key === 'idade') return 'anos';
  if (
    key === 'duracaoMetaMin' ||
    path.includes('duracao_por_dia_min.') ||
    path.includes('duracao_sessao_min.')
  )
    return 'min';
  if (key === 'horas_sono' || key === 'media_sono_horas') return 'h';
  if (/_kg_sem$/.test(key)) return 'kg/semana';
  if (/_pct$|^pct_/.test(key)) return '%';
  if (/_seg$|_sec$/.test(key)) return 's';
  if (/_dias$|_days$/.test(key)) return 'dias';
  if (/_semanas$/.test(key)) return 'semanas';
  if (
    /^(duracao|tempo)|_total_min_real$/.test(key) &&
    /_min$|_min_real$/.test(key)
  )
    return 'min';
  return /_(kg|cm|km|g|kcal|ml|ms)$/.exec(key)?.[1];
}
const numeric =
  /^(meals|workout|cardio|basal|spent|balance|e1rm_variacao_pct|mediana_fadiga_1_5|tendencia_peso_kg_sem|ultima_carga_trabalho_kg|aderencia_.*_pct|media_.*|pct_refeicoes_foto|.*_kg|.*_cm|.*_seg|.*_min|.*_pct|.*_dias|fadiga_1_5|dor_0_10|reps_feitas|rir_real|distancia_km|valor_alvo|prazo_semanas)$/;
function indexSchema(schema: Schema, path: string, types: Map<string, string>) {
  for (const part of schema.allOf ?? schema.anyOf ?? [])
    indexSchema(part, path, types);
  const kind =
    [schema.type].flat().find((t) => t && t !== 'null') ??
    (schema.enum ? typeof schema.enum[0] : undefined);
  if (kind && kind !== 'null') types.set(path, kind);
  for (const [key, field] of Object.entries(schema.properties ?? {}))
    indexSchema(field, path + '.' + key, types);
  if (schema.items) indexSchema(schema.items, path + '[]', types);
}
const types = new Map<string, string>();
indexSchema(recordSchema as Schema, 'data', types);
indexSchema(plan, 'plano_ativo', types);

function expected(path: string, key: string, value: unknown) {
  const lookup = path
    .replace(/^dados_completos(?=\.|$)/, 'data')
    .replace(/^(perfil_usuario|perfil)(?=\.|$)/, 'data.user_profile')
    .replace(/^settings\.proposal\.(previousPlan|proposedPlan)/, 'plano_ativo');
  const known = types.get(lookup.replace(/^.*\.plan_json::/, 'plano_ativo.'));
  if (known) return known;
  if (value != null) return Array.isArray(value) ? 'array' : typeof value;
  if (
    [
      'encerramento',
      'troca_pontual',
      'meta_objetivo',
      'duracao_por_dia_min',
      'sinal_pendente_volume',
    ].includes(key)
  )
    return 'object';
  if (key === 'perfil') return 'object';
  if (key === 'creatina_tomada') return 'boolean';
  if (numeric.test(key) || path.includes('duracao_por_dia_min.'))
    return 'number';
  return 'string';
}

// One entry per path, not per row. Describe only the final, privacy-filtered
// payload. Never put example values or raw identifiers in the dictionary.
export function describeExport(payload: unknown) {
  if (!payload || Array.isArray(payload) || typeof payload !== 'object')
    throw Error('Arquivo de dados inválido.');
  const fields: Record<string, Field> = Object.create(null);
  function visit(parent: string, record: object) {
    for (const [key, value] of Object.entries(record)) {
      const path = parent
        ? parent + (parent.endsWith('::') ? '' : '.') + key
        : key;
      if (!fields[path]) {
        const tipo = expected(path, key, value);
        const significado =
          key === 'data' && parent
            ? 'Dia do registro'
            : (labels[key] ?? key.replaceAll('_', ' '));
        const unidade = unit(path, key);
        fields[path] = {
          nome: key,
          tipo,
          significado,
          referencia: reference(parent, key),
          ...(unidade ? { unidade } : {}),
        };
      }
      if (
        key === 'plan_json' &&
        typeof value === 'string' &&
        parent.endsWith('.plan_versions[]')
      ) {
        visit(path + '::', JSON.parse(value));
      }
      if (Array.isArray(value)) {
        for (const item of value)
          if (item && typeof item === 'object') visit(path + '[]', item);
      } else if (value && typeof value === 'object') visit(path, value);
    }
  }
  visit('', payload);
  return {
    ...payload,
    dicionario: {
      versao: 1,
      convencao:
        'Cada caminho identifica um campo. [] indica cada item da lista e :: indica o conteúdo JSON de um plano serializado. O tipo é o esperado quando preenchido. null indica valor ausente ou não aplicável.',
      campos: fields,
    },
  };
}

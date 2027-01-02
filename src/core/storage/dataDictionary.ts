import { indicators, indicatorKeys, type Indicator } from './monitoring';
import releases from '@/releases.json';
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
  tipo_item?: string;
};
const labels: Record<string, string> = {
  ...measurementLabels,
  contrato:'Versão do formato de intercâmbio com o agente',
  catalogo_versao:'Versão do catálogo de exercícios',
  versao_base:'Revisão local do plano usado como base',
  versao_contexto:'Versão interna que originou o último dossiê científico',
  contexto_anterior:'Dossiê científico da última proposta aplicada',
  monitoramento:'Visibilidade dos indicadores, sem inferir aderência',
  progress_photos: 'Fotos locais de progresso corporal (100% offline)',
  taken_at: 'Momento da captura da foto',
  angle: 'Ângulo corporal registrado na foto',
  calibracao_adaptativa_local: 'Diagnóstico local determinístico (EWMA/OLS, TDEE adaptativo, RIR empírico e prontidão)',
  pmid:'Identificador da publicação no PubMed',
  pmids:'Publicações que fundamentam esta conclusão',
  doi:'Identificador persistente da publicação',
  verificado_em:'Data da verificação bibliográfica',
  observar:'Indicadores a conferir na próxima revisão',
  fontes:'Referências científicas consultadas',
  critica:'Avaliação independente da evidência',
  decisoes:'Decisões fundamentadas sobre o plano',
  modo: 'Planejamento manual ou com assistente',
  nome: 'Nome informado',
  idade: 'Idade da pessoa',
  sexo: 'Sexo informado para estimativas',
  altura_cm: 'Altura da pessoa',
  peso_inicial_kg: 'Peso no início do acompanhamento',
  gordura_corporal_estimada_pct: 'Percentual estimado de gordura corporal',
  objetivo_principal: 'Objetivo principal do protocolo',
  meta_objetivo: 'Meta definida para o objetivo',
  descricao: 'Descrição da meta',
  unidade: 'Unidade escolhida para a meta',
  data_alvo: 'Data prevista para atingir a meta',
  nivel_experiencia: 'Experiência com treino de força',
  disponibilidade_dias_semana_lista: 'Dias disponíveis para treino',
  duracao_sessao_min: 'Tempo disponível por sessão',
  duracao_por_dia_min: 'Tempo disponível em cada dia da semana',
  segunda: 'Disponibilidade na segunda-feira',
  terca: 'Disponibilidade na terça-feira',
  quarta: 'Disponibilidade na quarta-feira',
  quinta: 'Disponibilidade na quinta-feira',
  sexta: 'Disponibilidade na sexta-feira',
  sabado: 'Disponibilidade no sábado',
  domingo: 'Disponibilidade no domingo',
  janela_horario_preferencial: 'Horário preferido para treinar',
  equipamentos: 'Equipamentos disponíveis',
  restricoes_movimento: 'Limitações de movimento informadas',
  medidas_iniciais: 'Medidas corporais no cadastro da anamnese',
  preferencias_rotina: 'Preferências para a rotina',
  data_inicio_creatina: 'Início do uso de creatina',
  usa_creatina: 'Uso habitual de creatina',
  modelo_agente_protocolo: 'Modelo escolhido para planejar e revisar',
  modelo_assistente_rapido: 'Modelo escolhido para respostas rápidas',
  exercicio_id: 'Identificador do exercício no catálogo',
  motivo: 'Motivo informado para a alteração',
  sessao_id: 'Identificador da sessão prescrita',
  tempo_total_treino_min: 'Duração total do treino',
  ordem_prescrita: 'Posição do exercício no plano',
  ordem_executada: 'Posição do exercício no treino realizado',
  concluido_direto: 'Conclusão registrada sem cronômetro',
  encerramento: 'Forma e momento de encerramento do exercício',
  tipo: 'Tipo do registro',
  registrado_em: 'Momento do registro',
  tipo_serie: 'Aquecimento, trabalho, calibração, drop set ou até a falha',
  meta_individual: 'Prescrição da série no momento da execução',
  series_personalizadas: 'Séries válidas prescritas em ordem de execução',
  carga_alvo_kg: 'Carga planejada para a série',
  reps_alvo: 'Repetições planejadas para a série',
  rir_alvo: 'Repetições planejadas em reserva',
  descanso_seg: 'Descanso planejado após a série',
  status_serie: 'Série concluída, pulada ou extra',
  tempo_execucao_serie_seg: 'Tempo de execução da série',
  descanso_real_seg: 'Descanso registrado após a série',
  observacao_padrao: 'Percepção estruturada da série para previsão de carga',
  observacao_personalizada: 'Nota livre da série para histórico e análise',
  fadiga_alta_serie: 'Fadiga alta durante a série',
  is_alternativo: 'Cardio alternativo ao prescrito',
  origem_registro: 'Método usado para registrar a atividade ou refeição',
  distancia_km: 'Distância percorrida',
  modalidade: 'Modalidade de cardio',
  intensidade: 'Intensidade da atividade',
  impacto: 'Nível de impacto da atividade',
  relacao_treino: 'Momento do cardio em relação ao treino',
  duracao_meta_min: 'Duração planejada',
  duracao_real_seg: 'Duração registrada',
  tempo_prolongado_seg: 'Tempo além da duração prevista',
  nome_refeicao: 'Nome da refeição',
  carboidrato_g: 'Quantidade de carboidratos',
  fibras_g: 'Quantidade de fibras alimentares',
  proteina_g: 'Quantidade de proteína',
  gordura_g: 'Quantidade de gordura',
  calorias_kcal: 'Energia alimentar estimada',
  confianca_ia: 'Confiança da estimativa do assistente',
  itens: 'Alimentos que compõem a refeição',
  porcao_estimada: 'Porção estimada do alimento',
  observacao_curta: 'Observação breve sobre a refeição estimada',
  categoria: 'Categoria da refeição ou template',
  metas_dia_descanso: 'Metas nutricionais para dias sem treino de força',
  plano_refeicoes: 'Distribuição planejada das refeições do dia',
  horario_sugerido: 'Horário sugerido para a refeição',
  alimentos_sugeridos: 'Sugestão de alimentos da refeição planejada',
  dias_aplicaveis: 'Tipo de dia em que a refeição planejada se aplica',
  meal_id: 'Refeição à qual pertence a pontuação',
  agua_ml: 'Volume de água ingerido',
  modo_registro: 'Registro por copos ou estimativa do dia',
  horas_sono: 'Duração do sono',
  observacao: 'Observação sobre o sono',
  nota_excecao_tipo: 'Categoria da ocorrência atípica',
  nota_excecao_texto: 'Descrição da ocorrência atípica',
  creatina_tomada: 'Consumo de creatina no dia',
  avatar: 'Personagem escolhido',
  e1rm_medio: 'Carga máxima estimada para uma repetição, média da sessão',
  e1rm_variacao_pct: 'Variação da carga máxima estimada entre sessões',
  mediana_fadiga_1_5: 'Mediana do cansaço informado, de 1 a 5',
  tendencia_peso_kg_sem: 'Variação semanal estimada do peso',
  dados_completos: 'Histórico compartilhado para revisão',
  agregados: 'Indicadores do intervalo de revisão',
  resumo_logs: 'Registros do intervalo de revisão',
  perfil_usuario: 'Anamnese compartilhada para planejamento',
  plano_ativo: 'Prescrições do plano vigente',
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
  monitoring: 'Indicadores visíveis neste perfil',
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
  if (parent.endsWith('.medidas_iniciais') && key !== 'date') return parent + '.date';
  const root = parent.startsWith('data.') ? 'data.' : 'dados_completos.';
  if (
    key === 'session_id' ||
    key === 'exercise_execution_id' ||
    key === 'plan_version' ||
    key === 'versao_plano'
  )
    return root + refs[key];
  if (parent === 'settings.session') {
    if (key === 'version') return 'data.plan_versions[].version';
    if (key === 'id') return refs.sessao_id;
  }
  if (key === 'valor_alvo') return parent + '.unidade';
  if (key === 'original_json') return parent + '.id';
  if (key === 'exercicio_id' && parent.startsWith('catalogo_')) return parent;
  if (Object.hasOwn(refs, key)) return refs[key];
  if (
    /^(exercicio_(prescrito|executado)|(prescrito|executado)_exercicio)_id$/.test(
      key,
    )
  )
    return refs.exercicio_id;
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
  if (key === 'cardio_tempo_prolongado_min') return 'min';
  if (key === 'reps_alvo' || (key === 'rir_alvo' && /meta_individual|series_personalizadas/.test(path))) return 'repetições';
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
  if (key==='contexto_anterior') return 'object';
  if (key==='versao_base'||key==='versao_contexto') return 'number';
  const lookup = path
    .replace(/^dados_completos(?=\.|$)/, 'data')
    .replace(/^(perfil_usuario|perfil)(?=\.|$)/, 'data.user_profile')
    .replace(/^settings\.proposal\.(previousPlan|proposedPlan)/, 'plano_ativo');
  const known = types.get(lookup.replace(/^.*\.plan_json::/, 'plano_ativo.'));
  if (known) return known;
  if (value != null) return Array.isArray(value) ? 'array' : typeof value;
  if (
    [
      'meta_individual',
      'encerramento',
      'troca_pontual',
      'meta_objetivo',
      'duracao_por_dia_min',
      'sinal_pendente_volume',
    ].includes(key)
  )
    return 'object';
  if (key === 'perfil') return 'object';
  if (path.includes('.meta_individual.')) {
    const kind = types.get('data.set_logs[].meta_individual.' + key);
    if (kind) return kind;
  }
  if (path === 'settings.monitoring') return 'object';
  if (path.startsWith('settings.monitoring.')) return 'boolean';
  if (path === 'settings.showCalories') return 'boolean';
  if (
    ['settings.session', 'settings.appearance', 'settings.proposal'].includes(
      path,
    )
  )
    return 'object';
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
          (parent === 'settings.monitoring' || parent === 'monitoramento') && Object.hasOwn(indicators, key)
            ? 'Exibir em ' + (key.endsWith('Today') ? 'Hoje · ' : 'Métricas · ') + indicators[key as Indicator][0]
            : key === 'data' && parent
            ? 'Dia do registro'
            : key === 'nome' && parent.endsWith('.itens[]')
              ? 'Nome do alimento'
              : key === 'id' && parent === 'settings.session'
                ? labels.sessao_id
                : Object.hasOwn(labels, key)
                  ? labels[key]
                  : key.replaceAll('_', ' ');
        const unidade = unit(path, key);
        const itemType = types.get(
          path.replace(/^dados_completos\./, 'data.').replace(/^.*\.plan_json::/, 'plano_ativo.') + '[]',
        );
        fields[path] = {
          ...(tipo === 'array' && itemType ? { tipo_item: itemType } : {}),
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
  // Complete backups can document nested fields even before the first row
  // exists. Do not add excluded fields to simple or agent-facing exports.
  if ('scope' in payload && payload.scope === 'complete') {
    visit('', { settings: { showCalories: null, monitoring:
      Object.fromEntries(indicatorKeys.map(key => [key, null])) } });
    for (const path of types.keys()) {
      if (!path.startsWith('data.') || path.endsWith('[]') || fields[path])
        continue;
      const dot = path.lastIndexOf('.');
      visit(path.slice(0, dot), { [path.slice(dot + 1)]: null });
    }
  }
  return {
    ...payload,
    dicionario: {
      versao: 1, // Format version, independent of the app release.
      versao_app: releases[0].version,
      revisao: releases[0].code,
      convencao:
        'Cada caminho identifica um campo. [] indica cada item da lista e :: indica o conteúdo JSON de um plano serializado. O tipo é o esperado quando preenchido. null indica valor ausente ou não aplicável.',
      campos: fields,
    },
  };
}

// Never query a user profile or infer types from stored values.
export function storageDictionary() {
  const dictionary = describeExport({ scope: 'complete', data: {} }).dicionario;
  delete dictionary.campos.scope;
  return dictionary;
}

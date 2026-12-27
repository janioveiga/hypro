#!/usr/bin/env node
// Offline and read-only: the output contains schema names and aggregate counts, never values.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import ts from 'typescript';
const [input, output] = process.argv.slice(2);
if (!input) {
  console.error(
    'Uso: node scripts/relatorio-dados.mjs CAMINHO_BACKUP.json [SAIDA.md]',
  );
  process.exit(1);
}
const backup = JSON.parse(readFileSync(input, 'utf8'));
if (
  !backup?.data ||
  typeof backup.data !== 'object' ||
  Array.isArray(backup.data)
)
  throw new Error('Backup inválido: objeto data ausente.');
const root = resolve(import.meta.dirname, '..');
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(resolve(dir, e.name))
      : /\.tsx?$/.test(e.name)
        ? [resolve(dir, e.name)]
        : [],
  );
}
const all = files(resolve(root, 'src')).map((path) => ({
  path: relative(root, path),
  text: readFileSync(path, 'utf8'),
}));
const declarations = new Map();
for (const f of all.filter((f) =>
  /core\/(types|storage\/types)/.test(f.path),
)) {
  const ast = ts.createSourceFile(f.path, f.text, ts.ScriptTarget.Latest, true);
  for (const node of ast.statements)
    if (
      (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
      node.name
    )
      declarations.set(node.name.text, node);
}
const mapping = {
  user_profile: 'UserProfile',
  plan_versions: 'PlanVersionRecord',
  disabled_exercises: 'DisabledExerciseRecord',
  clinical_flags: 'ClinicalFlagRecord',
  workout_sessions: 'WorkoutSessionLog',
  exercise_executions: 'ExerciseExecutionLog',
  set_logs: 'SetLog',
  cardio_logs: 'CardioLog',
  meal_logs: 'MealLog',
  meal_favorites: 'MealFavorite',
  pending_ai_queue: 'PendingAiQueueItem',
  hydration_logs: 'HydrationLog',
  sleep_logs: 'SleepLog',
  daily_checkins: 'DailyCheckinLog',
  gamification_state: 'GamificationState',
  gamification_events: 'GamificationEvent',
  avatar_insights: 'AvatarInsight',
  active_timer: 'ActiveTimerSnapshot',
};
const uses = new Map();
for (const f of all.filter(
  (f) => !/core\/(types|storage\/types)/.test(f.path),
)) {
  const ast = ts.createSourceFile(f.path, f.text, ts.ScriptTarget.Latest, true);
  const seen = new Set();
  function visit(n) {
    if (ts.isIdentifier(n)) seen.add(n.text);
    ts.forEachChild(n, visit);
  }
  visit(ast);
  for (const name of seen) {
    if (!uses.has(name)) uses.set(name, []);
    uses.get(name).push(f.path);
  }
}
const source = {
  user_profile: 'Anamnese e Perfil · manter preferências, restrições e metas',
  plan_versions: 'Plano e Protocolo · versionar prescrição e revisão',
  disabled_exercises: 'Preferências · impedir nova prescrição',
  clinical_flags: 'Alerta de dor · sinalizar bloqueio ou cautela',
  workout_sessions: 'Hoje e Treinos · localizar a sessão e medir duração',
  exercise_executions: 'Execução de treino · associar exercício e prescrição',
  set_logs: 'Séries e Treinos · avaliar execução e descanso',
  cardio_logs: 'Cardio e Treinos · medir atividade aeróbica',
  meal_logs: 'Alimentação · contabilizar consumo',
  meal_favorites: 'Alimentação · reaproveitar refeições',
  pending_ai_queue: 'Análise de refeições · retomar solicitação pendente',
  hydration_logs: 'Água · acumular consumo diário',
  sleep_logs: 'Sono · acompanhar recuperação',
  daily_checkins: 'Autoavaliação · acompanhar rotina e medidas',
  gamification_state: 'Automático · manter progresso do perfil',
  gamification_events: 'Automático · justificar recompensa e pontuação',
  avatar_insights: 'Assistente · armazenar orientação',
  active_timer: 'Cronômetro · retomar atividade',
};
const meanings = {
  id: 'identificador local',
  created_at: 'instante de criação',
  updated_at: 'última alteração',
  date: 'dia de referência',
  session_id: 'vínculo com sessão gravada',
  exercise_execution_id: 'vínculo com exercício executado',
  sessao_id: 'referência à sessão do plano',
  plan_version: 'versão usada na sessão',
  started_at: 'início',
  finished_at: 'término',
  logged_at: 'instante do lançamento',
  plan_json: 'prescrição completa serializada',
  schema_version: 'compatibilidade do formato',
  is_active: 'seleção do plano vigente',
  report_markdown: 'relatório da revisão',
  summary_diff_markdown: 'comparação entre versões',
  trigger_event: 'motivo da revisão',
  next_review_date: 'agendamento da próxima revisão',
  set_index: 'posição da série',
  rir_real: 'repetições em reserva ao encerrar',
  prescribed_rir_min: 'mínimo de repetições em reserva',
  prescribed_rir_max: 'máximo de repetições em reserva',
  prescribed_sets: 'quantidade de séries prevista',
  prescribed_reps_min: 'mínimo de repetições',
  prescribed_reps_max: 'máximo de repetições',
  prescribed_rest_seg: 'referência de descanso em segundos',
  red_flags: 'sinais clínicos de alerta',
  amplitude_rom: 'amplitude de movimento',
  override_type_applied: 'ajuste de prescrição aplicado',
  substituted_exercicio_id: 'exercício substituto',
  substitution_reason: 'motivo da substituição',
  image_base64: 'imagem fornecida para análise',
  text_prompt: 'descrição fornecida para análise',
  error_message: 'diagnóstico de falha',
  total_xp: 'experiência acumulada',
  level: 'nível alcançado',
  badges: 'conquistas',
  current_streak_days: 'sequência atual',
  longest_streak_days: 'maior sequência',
  last_active_date: 'último dia com atividade',
  precision_bonus: 'bônus por precisão',
  elapsed_sec: 'tempo decorrido em segundos',
  target_sec: 'duração prevista em segundos',
  paused_at: 'início da pausa',
  accumulated_paused_ms: 'pausas acumuladas em milissegundos',
  cardio_meta: 'dados de retomada do cardio',
  prolonging: 'continuação após atingir a meta',
  isAlternativo: 'sessão extra',
  duracaoMetaMin: 'duração prevista em minutos',
  ref_id: 'atividade vinculada',
  data_alvo: 'data calculada ou importada',
  concluido_direto: 'distingue conclusão sem cronometragem',
  fadiga_1_5: 'grau de cansaço informado',
  nota_excecao_texto: 'contexto de mudança de rotina',
};
let requiredMissing = 0,
  duplicates = 0,
  brokenPlans = 0,
  rows = 0;
const data = backup.data;
const recordsOf = (key) => objects([data[key]]);
const orphanCount = (child, field, parent, pk) => {
  const keys = new Set(recordsOf(parent).map((p) => p[pk]));
  return recordsOf(child).filter((c) => !keys.has(c[field])).length;
};
const lines = [
  '# Inventário agregado do backup',
  '',
  'O denominador conta os objetos que podem conter o campo. Zero e falso são valores. Nulos, textos em branco, objetos e listas vazios são excluídos da coluna de preenchimento. Uma lista vazia pode ser válida. Falhas contam apenas propriedades obrigatórias ausentes ou nulas sem previsão de nulo. As regras vêm dos tipos TypeScript. Não há valores de usuários neste arquivo.',
  '',
  'A origem é o fluxo funcional, incluindo cadastro manual e importação quando disponíveis. A finalidade indica o papel do campo dentro desse fluxo. As referências são pistas estáticas por identificador, sujeitas a homônimos. Sem referência direta, um campo ainda pode ser transportado dentro de um objeto. A classificação de privacidade de cada seção abrange todos os campos em contexto.',
  '',
];
function members(node) {
  return node && ts.isInterfaceDeclaration(node)
    ? node.members
    : node && ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type)
      ? node.type.members
      : node && ts.isTypeLiteralNode(node)
        ? node.members
        : [];
}
function expand(typeNode) {
  if (!typeNode) return null;
  if (ts.isArrayTypeNode(typeNode)) return expand(typeNode.elementType);
  if (ts.isParenthesizedTypeNode(typeNode)) return expand(typeNode.type);
  if (ts.isUnionTypeNode(typeNode)) {
    for (const t of typeNode.types) {
      const found = expand(t);
      if (found) return found;
    }
    return null;
  }
  if (ts.isTypeLiteralNode(typeNode)) return typeNode;
  if (ts.isTypeReferenceNode(typeNode))
    return declarations.get(typeNode.typeName.getText());
  return null;
}
function objects(values) {
  return values
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .filter((v) => v && typeof v === 'object' && !Array.isArray(v));
}
function scan(node, parents, prefix, depth, ancestry, collection) {
  if (depth > 8 || !node || ancestry.has(node)) return;
  const nextAncestry = new Set(ancestry).add(node);
  for (const m of members(node)) {
    if (
      !ts.isPropertySignature(m) ||
      !m.name ||
      !(ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))
    )
      continue;
    const key = m.name.text,
      path = prefix ? `${prefix}.${key}` : key;
    const present = parents.filter(
      (p) => Object.hasOwn(p, key) && p[key] != null,
    );
    const refs = uses.get(key) ?? [];
    const ui = refs.filter((p) => p.startsWith('src/components/'));
    const type = (m.type?.getText() ?? 'desconhecido')
      .replace(/\s+/g, ' ')
      .replaceAll('|', '\\|');
    const absent = parents.filter(
      (p) =>
        !m.questionToken &&
        (!Object.hasOwn(p, key) || (p[key] === null && !/\bnull\b/.test(type))),
    ).length;
    requiredMissing += absent;
    const filled = present.filter((p) => {
      const v = p[key];
      return typeof v === 'string'
        ? v.trim().length > 0
        : typeof v !== 'object' || Object.keys(v).length > 0;
    });
    const auto =
      /^(id|created_at|updated_at|started_at|finished_at|date|logged_at|session_id|exercise_execution_id|plan_version|set_index|is_active|schema_version|ordem_executada)$/;
    const origin = auto.test(key)
      ? 'Automático ou importado'
      : prefix.startsWith('plan_json')
        ? 'Plano manual ou assistido'
        : source[collection].split(' · ')[0];
    const purpose = meanings[key] ?? key.replaceAll('_', ' ');
    const ref = ui[0] ?? refs[0];
    lines.push(
      `| ${path} | ${type} | ${m.questionToken ? 'não' : 'sim'} | ${filled.length}/${parents.length} | ${absent} | ${origin} | ${purpose} | ${ref ?? 'Sem referência direta'} |`,
    );
    let child = expand(m.type);
    let children = objects(present.map((p) => p[key]));
    if (key === 'plan_json') {
      child = declarations.get('PlanoAtivo');
      children = present.flatMap((p) => {
        try {
          return objects([JSON.parse(p[key])]);
        } catch {
          brokenPlans++;
          return [];
        }
      });
    }
    if (child)
      scan(
        child,
        children,
        path + (ts.isArrayTypeNode(m.type) ? '[]' : ''),
        depth + 1,
        nextAncestry,
        collection,
      );
  }
}
for (const [collection, type] of Object.entries(mapping)) {
  if (!Object.hasOwn(data, collection)) {
    lines.push(`## ${collection}`, '', 'Coleção ausente no backup. Volume indisponível.', '');
    continue;
  }
  const records = recordsOf(collection);
  const pk = ['sleep_logs', 'daily_checkins'].includes(collection)
    ? 'date'
    : ['disabled_exercises', 'clinical_flags'].includes(collection)
      ? 'exercicio_id'
      : 'id';
  rows += records.length;
  if (collection !== 'active_timer')
    duplicates += records.length - new Set(records.map((r) => r[pk])).size;
  const privacy = collection.startsWith('gamification')
    ? 'Pessoal, vinculado ao perfil'
    : 'Pessoal, pode revelar dados sensíveis de saúde';
  lines.push(
    `## ${collection}`,
    '',
    `${source[collection]}. ${privacy}. Total de registros em ${type} — ${records.length}.`,
    '',
    '| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |',
    '| --- | --- | --- | ---: | ---: | --- | --- | --- |',
  );
  scan(declarations.get(type), records, '', 0, new Set(), collection);
  lines.push('');
}
lines.splice(
  2,
  0,
  '## Verificações estruturais',
  '',
  `- ${rows} registros nas ${Object.keys(mapping).filter((key) => Object.hasOwn(data, key)).length} coleções presentes de ${Object.keys(mapping).length} previstas. ${duplicates} chaves primárias repetidas.`,
  `- ${requiredMissing} ocorrências de campo obrigatório ausente ou nulo indevido. ${brokenPlans} planos com JSON ilegível.`,
  `- Versões ativas — ${recordsOf('plan_versions').filter((r) => r.is_active).length}. ${orphanCount('workout_sessions', 'plan_version', 'plan_versions', 'version')} sessões sem versão correspondente.`,
  `- ${orphanCount('exercise_executions', 'session_id', 'workout_sessions', 'id')} execuções sem sessão. ${orphanCount('set_logs', 'exercise_execution_id', 'exercise_executions', 'id')} séries sem execução.`,
  '',
);
const result = lines.join('\n').trimEnd() + '\n';
if (output && resolve(output) === resolve(input))
  throw new Error('Escolha um arquivo diferente do backup.');
if (output) writeFileSync(output, result, { flag: 'wx' });
else process.stdout.write(result);

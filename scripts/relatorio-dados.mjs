#!/usr/bin/env node
// Offline and read-only: the output contains schema names and aggregate counts, never values.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import ts from 'typescript';
const [input, output] = process.argv.slice(2);
if (!input) { console.error('Uso: node scripts/relatorio-dados.mjs CAMINHO_BACKUP.json [SAIDA.md]'); process.exit(1); }
const backup = JSON.parse(readFileSync(input, 'utf8'));
if (!backup?.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) throw new Error('Backup inválido: objeto data ausente.');
const root = resolve(import.meta.dirname, '..');
function files(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(resolve(dir, e.name)) : /\.tsx?$/.test(e.name) ? [resolve(dir, e.name)] : []); }
const all = files(resolve(root, 'src')).map(path => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }));
const declarations = new Map();
for (const f of all.filter(f => /core\/(types|storage\/types)/.test(f.path))) {
 const ast = ts.createSourceFile(f.path, f.text, ts.ScriptTarget.Latest, true);
 for (const node of ast.statements) if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name) declarations.set(node.name.text, node);
}
const mapping = {user_profile:'UserProfile',plan_versions:'PlanVersionRecord',disabled_exercises:'DisabledExerciseRecord',clinical_flags:'ClinicalFlagRecord',workout_sessions:'WorkoutSessionLog',exercise_executions:'ExerciseExecutionLog',set_logs:'SetLog',cardio_logs:'CardioLog',meal_logs:'MealLog',meal_favorites:'MealFavorite',pending_ai_queue:'PendingAiQueueItem',hydration_logs:'HydrationLog',sleep_logs:'SleepLog',daily_checkins:'DailyCheckinLog',gamification_state:'GamificationState',gamification_events:'GamificationEvent',avatar_insights:'AvatarInsight',active_timer:'ActiveTimerSnapshot'};
const uses = new Map();
for (const f of all.filter(f => !/core\/(types|storage\/types)/.test(f.path))) {
 const ast = ts.createSourceFile(f.path, f.text, ts.ScriptTarget.Latest, true);
 const seen = new Set();
 function visit(n) { if (ts.isIdentifier(n)) seen.add(n.text); ts.forEachChild(n, visit); }
 visit(ast);
 for (const name of seen) { if (!uses.has(name)) uses.set(name, []); uses.get(name).push(f.path); }
}
const lines = ['# Inventário agregado do backup', '', 'Gerado localmente, sem valores individuais. Preenchido significa presente e não nulo; listas vazias, zero e falso contam. A unidade do denominador é o número de objetos pai encontrados, incluindo elementos de listas. Obrigatoriedade é a do tipo TypeScript, não validação do formulário.', '', 'Origem/finalidade e referência são inferências estáticas por nome: referências homônimas podem não pertencer ao mesmo campo, e ausência não prova falta de uso. Consulte os caminhos citados. Objetos sem registros têm contagem 0/0.', ''];
function members(node) { return node && ts.isInterfaceDeclaration(node) ? node.members : node && ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type) ? node.type.members : node && ts.isTypeLiteralNode(node) ? node.members : []; }
function expand(typeNode) {
 if (!typeNode) return null;
 if (ts.isArrayTypeNode(typeNode)) return expand(typeNode.elementType);
 if (ts.isParenthesizedTypeNode(typeNode)) return expand(typeNode.type);
 if (ts.isUnionTypeNode(typeNode)) { for (const t of typeNode.types) { const found = expand(t); if (found) return found; } return null; }
 if (ts.isTypeLiteralNode(typeNode)) return typeNode;
 if (ts.isTypeReferenceNode(typeNode)) return declarations.get(typeNode.typeName.getText());
 return null;
}
function objects(values) { return values.flatMap(v => Array.isArray(v) ? v : [v]).filter(v => v && typeof v === 'object' && !Array.isArray(v)); }
function scan(node, parents, prefix, depth, ancestry) {
 if (depth > 8 || !node || ancestry.has(node)) return;
 const nextAncestry = new Set(ancestry).add(node);
 for (const m of members(node)) {
  if (!ts.isPropertySignature(m) || !m.name || !(ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))) continue;
  const key = m.name.text, path = prefix ? `${prefix}.${key}` : key;
  const present = parents.filter(p => Object.hasOwn(p, key) && p[key] != null);
  const refs = uses.get(key) ?? [];
  const ui = refs.filter(p => p.startsWith('src/components/'));
  const engine = refs.filter(p => !p.startsWith('src/components/'));
  const origin = ui.length ? `Interface: ${ui.slice(0, 3).join(', ')}` : /^(id|created_at|updated_at|started_at|finished_at|date|logged_at)$/.test(key) ? 'Gerado ou preenchido pelo aplicativo; importação possível' : 'Aplicativo, plano ou importação; verificar produtor';
  const purpose = engine.length ? `Referências: ${engine.slice(0, 3).join(', ')}` : ui.length ? 'Exibição ou entrada na interface; verificar fluxo' : 'Sem referência estática identificada; uso não confirmado';
  lines.push(`| ${path} | ${(m.type?.getText() ?? 'desconhecido').replaceAll('|', '\\|')} | ${m.questionToken ? 'não' : 'sim'} | ${present.length}/${parents.length} | ${origin} | ${purpose} |`);
  let child = expand(m.type); let children = objects(present.map(p => p[key]));
  if (key === 'plan_json') { child = declarations.get('PlanoAtivo'); children = present.flatMap(p => { try { return objects([JSON.parse(p[key])]); } catch { return []; } }); }
  if (child) scan(child, children, path + (ts.isArrayTypeNode(m.type) ? '[]' : ''), depth + 1, nextAncestry);
 }
}
for (const [collection, type] of Object.entries(mapping)) {
 const records = objects([backup.data[collection]]);
 lines.push(`## ${collection}`, '', `Registros: ${records.length}. Tipo: ${type}.`, '', '| Campo | Tipo declarado | Obrigatório no tipo | Preenchidos | Origem provável | Finalidade / uso provável |', '| --- | --- | --- | ---: | --- | --- |');
 scan(declarations.get(type), records, '', 0, new Set());
 lines.push('');
}
const result = lines.join('\n') + '\n'; if (output) writeFileSync(output, result); else process.stdout.write(result);

#!/usr/bin/env node
// Offline, read-only inventory. It deliberately never prints record values.
import { readFileSync, writeFileSync } from 'node:fs';

const [input, output] = process.argv.slice(2);
if (!input) { console.error('Uso: node scripts/relatorio-dados.mjs CAMINHO_BACKUP.json [SAIDA.md]'); process.exit(1); }
const backup = JSON.parse(readFileSync(input, 'utf8'));
if (!backup || typeof backup.data !== 'object' || Array.isArray(backup.data) || !backup.data) throw new Error('Backup inválido: objeto data ausente.');
const source = readFileSync(new URL('../src/core/types/logs.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/core/storage/types.ts', import.meta.url), 'utf8');
const mapping = {user_profile:'UserProfile',plan_versions:'PlanVersionRecord',disabled_exercises:'DisabledExerciseRecord',clinical_flags:'ClinicalFlagRecord',workout_sessions:'WorkoutSessionLog',exercise_executions:'ExerciseExecutionLog',set_logs:'SetLog',cardio_logs:'CardioLog',meal_logs:'MealLog',meal_favorites:'MealFavorite',pending_ai_queue:'PendingAiQueueItem',hydration_logs:'HydrationLog',sleep_logs:'SleepLog',daily_checkins:'DailyCheckinLog',gamification_state:'GamificationState',gamification_events:'GamificationEvent',avatar_insights:'AvatarInsight',active_timer:'ActiveTimerSnapshot'};
const lines = ['# Inventário agregado do backup', '', 'Gerado localmente a partir do esquema TypeScript e do backup fornecido. Não contém valores individuais.', '', 'Preenchido = propriedade presente e não nula; zero, falso, texto vazio e listas vazias contam como preenchidos. Obrigatório descreve o tipo, não validação de formulário.', ''];
for (const [collection, type] of Object.entries(mapping)) {
 const value = backup.data[collection]; const records = Array.isArray(value) ? value.filter(x => x && typeof x === 'object') : value && typeof value === 'object' ? [value] : [];
 const match = source.match(new RegExp(`export interface ${type} \\{([\\s\\S]*?)\\n\\}`));
 lines.push(`## ${collection}`, '', `Registros: ${records.length}. Tipo: ${type}.`, '', '| Campo | Tipo declarado | Obrigatório no tipo | Preenchidos |', '| --- | --- | --- | ---: |');
 const declared = new Set();
 for (const line of (match?.[1] ?? '').split('\n')) {
  const m = line.trim().match(/^([\w]+)(\?)?:\s*(.+?);(?:\s*\/\/.*)?$/); if (!m) continue;
  const [, key, optional, fieldType] = m; declared.add(key);
  const count = records.filter(record => Object.hasOwn(record, key) && record[key] !== null && record[key] !== undefined).length;
  lines.push(`| ${key} | ${fieldType.replaceAll('|', '\\|')} | ${optional ? 'não' : 'sim'} | ${count}/${records.length} |`);
 }
 const extras = [...new Set(records.flatMap(record => Object.keys(record)))].filter(k => !declared.has(k));
 for (const key of extras) lines.push(`| ${key.replaceAll('|','\\|')} | não declarado na interface | não determinado | ${records.filter(r => r[key] != null).length}/${records.length} |`);
 lines.push('');
}
const result = lines.join('\n') + '\n'; if (output) writeFileSync(output, result); else process.stdout.write(result);

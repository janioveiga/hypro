import { activityHistory, dailyEnergy } from '../engine/energy';
import { readSettings, restoreSettings, validateSettings, type PersonalSettings } from './profileSettings';
import { upgradeV1ToV1_1, validatePlanoAtivo } from '@/core/engine/schemaValidator';
import { validateBackupRecords, validateBackupRelationships } from './backupRecords';
import {
  createEmptyDatabaseSnapshot,
  type HyproDatabaseSnapshot,
  type HyproRepository,
} from './types';

export const BACKUP_VERSION = '1.0.0' as const;

export interface HyproBackupEnvelope {
  backup_version: typeof BACKUP_VERSION;
  exported_at: string;
  data: HyproDatabaseSnapshot;
  settings?: PersonalSettings;
  estimated_daily_kcal?: ReturnType<typeof dailyEnergy>;
}

export interface BackupImportSummary {
  planVersionsCount: number;
  workoutsCount: number;
  daysCount: number;
}

const FORBIDDEN_SECRET_KEY_REGEX = /(api[_-]?key|gemini[_-]?key|secret)/i;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Recursively strips any property whose key matches forbidden API key / secret patterns.
 */
function stripSecretKeysDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretKeysDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (FORBIDDEN_SECRET_KEY_REGEX.test(key)) {
        continue;
      }
      out[key] = stripSecretKeysDeep(val);
    }
    return out as T;
  }
  return value;
}

/**
 * Detects any forbidden secret key anywhere in an object tree (used on import validation).
 */
export function findForbiddenSecretKey(value: unknown, path = ''): string | null {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenSecretKey(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (isPlainObject(value)) {
    for (const [key, val] of Object.entries(value)) {
      const nextPath = path ? `${path}.${key}` : key;
      if (FORBIDDEN_SECRET_KEY_REGEX.test(key)) {
        return nextPath;
      }
      const hit = findForbiddenSecretKey(val, nextPath);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Exports all local repository tables into a portable JSON snapshot.
 * Explicitly strips and forbids any Gemini API key or secret field.
 */
export async function exportBackupJson(repo: HyproRepository): Promise<string> {
  const snapshot = await repo.exportSnapshot();
  const sanitizedData = stripSecretKeysDeep(snapshot);
  for (const row of sanitizedData.plan_versions) {
    const plan = JSON.parse(row.plan_json);
    if (findForbiddenSecretKey(plan)) row.plan_json = JSON.stringify(stripSecretKeysDeep(plan));
  }

  const envelope: HyproBackupEnvelope = {
    backup_version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: sanitizedData,
    settings: readSettings(),
    estimated_daily_kcal: dailyEnergy(activityHistory({
      workoutSessions:snapshot.workout_sessions,
      exerciseExecutions:snapshot.exercise_executions,
      setLogs:snapshot.set_logs,
      allCardioLogs:snapshot.cardio_logs,
      recentCheckins:snapshot.daily_checkins,
      initialWeight:snapshot.user_profile?.peso_inicial_kg??null,
    }),snapshot.meal_logs),
  };

  const leaked = findForbiddenSecretKey(envelope);
  if (leaked) {
    throw new Error(`Exportação abortada: chave sensível detectada em "${leaked}".`);
  }

  return JSON.stringify(envelope, null, 2);
}

function prepareBackupImport(rawJson: string): {
  snapshot: HyproDatabaseSnapshot;
  settings?: PersonalSettings;
  summary: BackupImportSummary;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(
      `Backup JSON inválido (erro de sintaxe): ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Backup inválido: raiz deve ser um objeto JSON.');
  }

  const forbiddenKey = findForbiddenSecretKey(parsed);
  if (forbiddenKey) {
    throw new Error(
      `Backup rejeitado por segurança: chave proibida "${forbiddenKey}" não deve constar em arquivos de backup.`
    );
  }

  if (parsed.backup_version !== BACKUP_VERSION) {
    throw new Error(
      `Versão de backup não suportada: "${String(parsed.backup_version)}". Esperado "${BACKUP_VERSION}".`
    );
  }

  if (typeof parsed.exported_at !== 'string' || Number.isNaN(Date.parse(parsed.exported_at))) {
    throw new Error('Backup inválido: campo "exported_at" ausente ou malformado.');
  }

  if (!isPlainObject(parsed.data)) {
    throw new Error('Backup inválido: objeto "data" ausente.');
  }

  const rawData = parsed.data;
  validateBackupRecords(rawData);

  const snapshot: HyproDatabaseSnapshot = {
    ...createEmptyDatabaseSnapshot(),
    ...rawData,
    plan_versions: rawData.plan_versions.map((pv) => {
      let planObj: unknown;
      try {
        planObj = JSON.parse(pv.plan_json);
      } catch {
        throw new Error(`Backup inválido: plan_json corrompido na versão ${String(pv.version)}.`);
      }

      if (findForbiddenSecretKey(planObj)) throw new Error('O plano contém uma credencial proibida.');
      const upgraded =
        isPlainObject(planObj) && planObj.schema_version === '1.0.0'
          ? upgradeV1ToV1_1(planObj)
          : planObj;
      const check = validatePlanoAtivo(upgraded, { enforceCatalog: false });
      if (!check.valid || !check.plan) {
        throw new Error(
          `Backup inválido: plano v${String(pv.version)} falhou validação: ${check.errors.join('; ')}`
        );
      }
      return {
        ...pv,
        schema_version: check.plan.schema_version,
        plan_json: JSON.stringify(check.plan),
      };
    }),
  };

  validateBackupRelationships(snapshot);

  const uniqueDays = new Set<string>();
  for (const ws of snapshot.workout_sessions) uniqueDays.add(ws.date.slice(0, 10));
  for (const c of snapshot.cardio_logs) uniqueDays.add(c.date.slice(0, 10));
  for (const m of snapshot.meal_logs) uniqueDays.add(m.date.slice(0, 10));
  for (const h of snapshot.hydration_logs) uniqueDays.add(h.date.slice(0, 10));
  for (const s of snapshot.sleep_logs) uniqueDays.add(s.date.slice(0, 10));
  for (const d of snapshot.daily_checkins) uniqueDays.add(d.date.slice(0, 10));

  return {
    snapshot,
    settings: parsed.settings === undefined ? undefined : validateSettings(parsed.settings),
    summary: {
      planVersionsCount: snapshot.plan_versions.length,
      workoutsCount: snapshot.workout_sessions.length,
      daysCount: uniqueDays.size,
    },
  };
}

/** Validates the backup and returns the counts for user confirmation without opening storage. */
export function previewBackupImport(rawJson: string): BackupImportSummary {
  return prepareBackupImport(rawJson).summary;
}

/** Validates again before atomically replacing stored data. */
export async function validateAndImportBackupJson(
  repo: HyproRepository,
  rawJson: string
): Promise<BackupImportSummary> {
  const { snapshot, summary, settings } = prepareBackupImport(rawJson);
  await restoreSettings(settings, true, () => repo.replaceAllData(snapshot));
  return summary;
}

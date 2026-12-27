import { upgradeV1ToV1_1, validatePlanoAtivo } from '@/core/engine/schemaValidator';
import {
  createDefaultGamificationState,
  createEmptyDatabaseSnapshot,
  type HyproDatabaseSnapshot,
  type HyproRepository,
} from './types';

export const BACKUP_VERSION = '1.0.0' as const;

export interface HyproBackupEnvelope {
  backup_version: typeof BACKUP_VERSION;
  exported_at: string;
  data: HyproDatabaseSnapshot;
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
function findForbiddenSecretKey(value: unknown, path = ''): string | null {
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

const REQUIRED_ARRAY_KEYS: ReadonlyArray<keyof HyproDatabaseSnapshot> = [
  'plan_versions',
  'disabled_exercises',
  'clinical_flags',
  'workout_sessions',
  'exercise_executions',
  'set_logs',
  'cardio_logs',
  'meal_logs',
  'meal_favorites',
  'pending_ai_queue',
  'hydration_logs',
  'sleep_logs',
  'daily_checkins',
  'gamification_events',
  'avatar_insights',
];

/**
 * Exports all local repository tables into a portable JSON snapshot.
 * Explicitly strips and forbids any Gemini API key or secret field.
 */
export async function exportBackupJson(repo: HyproRepository): Promise<string> {
  const snapshot = await repo.exportSnapshot();
  const sanitizedData = stripSecretKeysDeep(snapshot);

  const envelope: HyproBackupEnvelope = {
    backup_version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: sanitizedData,
  };

  const leaked = findForbiddenSecretKey(envelope);
  if (leaked) {
    throw new Error(`Exportação abortada: chave sensível detectada em "${leaked}".`);
  }

  return JSON.stringify(envelope, null, 2);
}

/**
 * Validates backup JSON structure, forbidden secret keys, and embedded plan versions
 * BEFORE atomically replacing repository data. Throws a descriptive error without
 * mutating existing data if validation fails.
 */
export async function validateAndImportBackupJson(
  repo: HyproRepository,
  rawJson: string
): Promise<BackupImportSummary> {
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
  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!Array.isArray(rawData[key])) {
      throw new Error(`Backup inválido: tabela "${key}" deve ser um array.`);
    }
  }

  // Validate embedded plan_versions JSON payloads before mutating storage
  const baseEmpty = createEmptyDatabaseSnapshot();
  const validatedSnapshot: HyproDatabaseSnapshot = {
    ...baseEmpty,
    user_profile: (rawData.user_profile as HyproDatabaseSnapshot['user_profile']) ?? null,
    plan_versions: (rawData.plan_versions as HyproDatabaseSnapshot['plan_versions']).map((pv) => {
      if (!isPlainObject(pv) || typeof pv.plan_json !== 'string') {
        throw new Error('Backup inválido: registro em plan_versions sem plan_json válido.');
      }
      let planObj: unknown;
      try {
        planObj = JSON.parse(pv.plan_json);
      } catch {
        throw new Error(`Backup inválido: plan_json corrompido na versão ${String(pv.version)}.`);
      }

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
    disabled_exercises: rawData.disabled_exercises as HyproDatabaseSnapshot['disabled_exercises'],
    clinical_flags: rawData.clinical_flags as HyproDatabaseSnapshot['clinical_flags'],
    workout_sessions: rawData.workout_sessions as HyproDatabaseSnapshot['workout_sessions'],
    exercise_executions: rawData.exercise_executions as HyproDatabaseSnapshot['exercise_executions'],
    set_logs: rawData.set_logs as HyproDatabaseSnapshot['set_logs'],
    cardio_logs: rawData.cardio_logs as HyproDatabaseSnapshot['cardio_logs'],
    meal_logs: rawData.meal_logs as HyproDatabaseSnapshot['meal_logs'],
    meal_favorites: rawData.meal_favorites as HyproDatabaseSnapshot['meal_favorites'],
    pending_ai_queue: rawData.pending_ai_queue as HyproDatabaseSnapshot['pending_ai_queue'],
    hydration_logs: rawData.hydration_logs as HyproDatabaseSnapshot['hydration_logs'],
    sleep_logs: rawData.sleep_logs as HyproDatabaseSnapshot['sleep_logs'],
    daily_checkins: rawData.daily_checkins as HyproDatabaseSnapshot['daily_checkins'],
    gamification_state: isPlainObject(rawData.gamification_state)
      ? (rawData.gamification_state as unknown as HyproDatabaseSnapshot['gamification_state'])
      : createDefaultGamificationState(),
    gamification_events: rawData.gamification_events as HyproDatabaseSnapshot['gamification_events'],
    avatar_insights: rawData.avatar_insights as HyproDatabaseSnapshot['avatar_insights'],
    active_timer: (rawData.active_timer as HyproDatabaseSnapshot['active_timer']) ?? null,
  };

  // Atomic replacement only after every check succeeds
  await repo.replaceAllData(validatedSnapshot);

  const uniqueDays = new Set<string>();
  for (const ws of validatedSnapshot.workout_sessions) uniqueDays.add(ws.date.slice(0, 10));
  for (const c of validatedSnapshot.cardio_logs) uniqueDays.add(c.date.slice(0, 10));
  for (const m of validatedSnapshot.meal_logs) uniqueDays.add(m.date.slice(0, 10));
  for (const h of validatedSnapshot.hydration_logs) uniqueDays.add(h.date.slice(0, 10));
  for (const s of validatedSnapshot.sleep_logs) uniqueDays.add(s.date.slice(0, 10));
  for (const d of validatedSnapshot.daily_checkins) uniqueDays.add(d.date.slice(0, 10));

  return {
    planVersionsCount: validatedSnapshot.plan_versions.length,
    workoutsCount: validatedSnapshot.workout_sessions.length,
    daysCount: uniqueDays.size,
  };
}

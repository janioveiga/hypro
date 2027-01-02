import {describeExport} from '@/core/storage/dataDictionary';
import { snapshotFields, decodeExportFields } from "./exportFields";
import {
  recentSnapshot,
  mergeSnapshots,
  periodEnding,
  profileFromProtocol,
  type ExportScope,
  type RestoreMode,
} from "./backupScopes";
import { activityHistory, dailyEnergy } from "../engine/energy";
import {
  keys as settingKeys,
  readSettings,
  restoreSettings,
  validateSettings,
  type PersonalSettings,
} from "./profileSettings";
import {
  upgradeV1ToV1_1,
  validatePlanoAtivo,
} from "@/core/engine/schemaValidator";
import {
  validateBackupRecords,
  validateBackupRelationships,
} from "./backupRecords";
import {
  createEmptyDatabaseSnapshot,
  type HyproDatabaseSnapshot,
  type HyproRepository,
} from "./types";

const optionalSettings = ['accountName', ...Object.keys(settingKeys)];

export const BACKUP_VERSION = "1.0.0" as const;

export interface HyproBackupEnvelope {
  backup_version: typeof BACKUP_VERSION;
  exported_at: string;
  scope?: ExportScope;
  period?: ReturnType<typeof periodEnding>;
  data: HyproDatabaseSnapshot;
  settings?: PersonalSettings;
  estimated_daily_kcal?: ReturnType<typeof dailyEnergy>;
}

export interface BackupImportSummary {
  planVersionsCount: number;
  workoutsCount: number;
  daysCount: number;
  scope: ExportScope;
}

const FORBIDDEN_SECRET_KEY_REGEX = /(api[_-]?key|gemini[_-]?key|secret)/i;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
export function findForbiddenSecretKey(
  value: unknown,
  path = "",
): string | null {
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
export async function exportBackupJson(
  repo: HyproRepository,
  scope: ExportScope = "complete",
  today?: string,
): Promise<string> {
  const now = new Date();
  const end =
    today ??
    new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  const source = await repo.exportSnapshot();
  const snapshot = scope === "simple" ? recentSnapshot(source, end) : source;
  const sanitizedData = stripSecretKeysDeep(snapshot);
  for (const row of sanitizedData.plan_versions) {
    const plan = JSON.parse(row.plan_json);
    if (findForbiddenSecretKey(plan))
      row.plan_json = JSON.stringify(stripSecretKeysDeep(plan));
    if (typeof row.original_json === "string") {
      try {
        const orig = JSON.parse(row.original_json.replace(/^\uFEFF/, ""));
        if (findForbiddenSecretKey(orig)) {
          row.original_json = JSON.stringify(stripSecretKeysDeep(orig));
        }
      } catch {
        // Leave non-JSON/corrupt original_json untouched so import reports it cleanly
      }
    }
  }

  const envelope: HyproBackupEnvelope = {
    backup_version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: sanitizedData,
    scope,
    ...(scope === "complete"
      ? { settings: readSettings() }
      : { period: periodEnding(end) }),
    estimated_daily_kcal: dailyEnergy(
      activityHistory({
        workoutSessions: snapshot.workout_sessions,
        exerciseExecutions: snapshot.exercise_executions,
        setLogs: snapshot.set_logs,
        allCardioLogs: snapshot.cardio_logs,
        recentCheckins: snapshot.daily_checkins,
        profile: source.user_profile,
        initialWeight: source.user_profile?.peso_inicial_kg ?? null,
      }),
      snapshot.meal_logs,
    ),
  };

  const leaked = findForbiddenSecretKey(envelope);
  if (leaked) {
    throw new Error(
      `Exportação abortada: chave sensível detectada em "${leaked}".`,
    );
  }

  const data = snapshotFields(envelope.data);
  if (!envelope.settings)
    return JSON.stringify(describeExport({ ...envelope, data }), null, 2);

  // Only a complete archive includes personal preferences and original files.
  const settings = {
    ...Object.fromEntries(optionalSettings.map((key) => [key, null])),
    ...envelope.settings,
  };
  const plan_versions = data.plan_versions.map((row) => ({
    ...row,
    original_json: row.original_json ?? null,
  }));
  return JSON.stringify(describeExport({
    ...envelope, settings, data: { ...data, plan_versions },
  }), null, 2);
}

function prepareBackupImport(rawJson: string): {
  snapshot: HyproDatabaseSnapshot;
  simple: boolean;
  settings?: PersonalSettings;
  summary: BackupImportSummary;
} {
  const cleaned = rawJson.replace(/^\uFEFF/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(
      `Backup JSON inválido (erro de sintaxe): ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!isPlainObject(parsed)) {
    throw new Error("Backup inválido: raiz deve ser um objeto JSON.");
  }

  const forbiddenKey = findForbiddenSecretKey(parsed);
  if (forbiddenKey) {
    throw new Error(
      `Backup rejeitado por segurança: chave proibida "${forbiddenKey}" não deve constar em arquivos de backup.`,
    );
  }

  if (parsed.backup_version !== BACKUP_VERSION) {
    throw new Error(
      `Versão de backup não suportada: "${String(parsed.backup_version)}". Esperado "${BACKUP_VERSION}".`,
    );
  }

  if (
    typeof parsed.exported_at !== "string" ||
    Number.isNaN(Date.parse(parsed.exported_at))
  ) {
    throw new Error(
      'Backup inválido: campo "exported_at" ausente ou malformado.',
    );
  }

  if (!isPlainObject(parsed.data)) {
    throw new Error('Backup inválido: objeto "data" ausente.');
  }

  if (
    parsed.scope !== undefined &&
    parsed.scope !== "simple" &&
    parsed.scope !== "complete"
  )
    throw Error("Tipo de cópia desconhecido.");
  const simple = parsed.scope === "simple";
  if (simple) {
    const period = parsed.period;
    if (
      !isPlainObject(period) ||
      typeof period.end !== "string" ||
      periodEnding(period.end).start !== period.start ||
      parsed.settings !== undefined
    )
      throw Error("Cópia simples inválida. Confira o período de 20 dias.");
  }
  const rawData = parsed.data;
  // Empty preferences from another device must not clear local choices on merge.
  if (isPlainObject(parsed.settings))
    for (const key of optionalSettings)
      if (parsed.settings[key] === null) delete parsed.settings[key];
  if (Array.isArray(rawData.plan_versions))
    for (const row of rawData.plan_versions)
      if (isPlainObject(row) && row.original_json === null) delete row.original_json;
  decodeExportFields(rawData);
  validateBackupRecords(rawData);

  const snapshot: HyproDatabaseSnapshot = {
    ...createEmptyDatabaseSnapshot(),
    ...rawData,
    plan_versions: rawData.plan_versions.map((pv) => {
      if (pv.original_json !== undefined) {
        if (typeof pv.original_json !== 'string') {
          throw Error('Arquivo original inválido no plano importado.');
        }
        let origObj: unknown;
        try {
          origObj = JSON.parse(pv.original_json.replace(/^\uFEFF/, ''));
        } catch {
          throw Error(`Arquivo original inválido ou corrompido na versão ${String(pv.version)}.`);
        }
        if (findForbiddenSecretKey(origObj)) {
          throw Error('Arquivo original inválido ou com credenciais.');
        }
      }
      let planObj: unknown;
      try {
        planObj = JSON.parse(pv.plan_json);
      } catch {
        throw new Error(
          `Backup inválido: plan_json corrompido na versão ${String(pv.version)}.`,
        );
      }

      if (findForbiddenSecretKey(planObj))
        throw new Error("O plano contém uma credencial proibida.");
      const upgraded =
        isPlainObject(planObj) && planObj.schema_version === "1.0.0"
          ? upgradeV1ToV1_1(planObj)
          : planObj;
      const check = validatePlanoAtivo(upgraded, { enforceCatalog: false });
      if (!check.valid || !check.plan) {
        throw new Error(
          `Backup inválido: plano v${String(pv.version)} falhou validação: ${check.errors.join("; ")}`,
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
  for (const ws of snapshot.workout_sessions)
    uniqueDays.add(ws.date.slice(0, 10));
  for (const c of snapshot.cardio_logs) uniqueDays.add(c.date.slice(0, 10));
  for (const m of snapshot.meal_logs) uniqueDays.add(m.date.slice(0, 10));
  for (const h of snapshot.hydration_logs) uniqueDays.add(h.date.slice(0, 10));
  for (const s of snapshot.sleep_logs) uniqueDays.add(s.date.slice(0, 10));
  for (const d of snapshot.daily_checkins) uniqueDays.add(d.date.slice(0, 10));

  return {
    snapshot,
    simple,
    settings:
      parsed.settings === undefined
        ? undefined
        : validateSettings(parsed.settings),
    summary: {
      planVersionsCount: snapshot.plan_versions.length,
      workoutsCount: snapshot.workout_sessions.length,
      daysCount: uniqueDays.size,
      scope: simple ? "simple" : "complete",
    },
  };
}

/** Validates the backup and returns the counts for user confirmation without opening storage. */
export function previewBackupImport(rawJson: string): BackupImportSummary {
  return prepareBackupImport(rawJson).summary;
}

/** Imports are additive unless the user explicitly authorizes replacement. */
export async function validateAndImportBackupJson(
  repo: HyproRepository,
  rawJson: string,
  mode: RestoreMode = "merge",
): Promise<BackupImportSummary> {
  const { snapshot, summary, settings, simple } = prepareBackupImport(rawJson);
  const replace = mode === "replace";
  if (replace && simple)
    throw Error("Use uma cópia completa para substituir todo o histórico.");
  const next = replace
    ? snapshot
    : mergeSnapshots(await repo.exportSnapshot(), snapshot);
  const active = next.plan_versions.find((row) => row.is_active);
  if (!next.user_profile && active && simple)
    next.user_profile = profileFromProtocol(
      JSON.parse(active.plan_json),
      new Date().toISOString(),
    );
  validateBackupRecords(next);
  validateBackupRelationships(next);
  await restoreSettings(settings, replace, () => repo.replaceAllData(next));
  return summary;
}

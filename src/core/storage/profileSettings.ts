import { isMonitoring, type Monitoring } from "./monitoring";
import {
  accountStorageName,
  activeAccountId,
  listLocalAccounts,
  LOCAL_ACCOUNTS_KEY,
} from "./localAccounts";
import { safeGetItem, safeRemoveItem, safeSetItem } from "../utils/safeStorage";
import { validatePlanoAtivo } from "../engine/schemaValidator";
import type { PendingPlanProposal } from "@/state/useBayGymStore";
import type { BayGymAvatarId } from "@/components/avatar/BayGymAvatars";
import type { Format } from "../ai/provider";

const LAST_EXERCISE_KEY = accountStorageName("gymbay.lastExercise.v1");

export const keys = {
  monitoring: accountStorageName("gymbay.monitoring.v1"),
  showCalories: accountStorageName("gymbay.showCalories"),
  appearance: accountStorageName("gymbay.appearance.v1"),
  avatar: accountStorageName("baygym_avatar_id"),
  proposal: accountStorageName("gymbay.proposal"),
  session: accountStorageName("gymbay.selectedSession"),
  provider: accountStorageName("gymbay.provider"),
};
export interface PersonalSettings {
  monitoring?: Partial<Monitoring>;
  showCalories?: boolean;
  accountName?: string;
  appearance?: { color: string; movement: string; mode: string };
  avatar?: BayGymAvatarId;
  proposal?: PendingPlanProposal;
  session?: { date: string; id: string; version: number };
  provider?: Format;
}
export function readSettings(): PersonalSettings {
  const values: PersonalSettings = {};
  const name = listLocalAccounts().find((a) => a.id === activeAccountId)?.name;
  if (name) values.accountName = name;
  for (const key of Object.keys(keys) as (keyof typeof keys)[]) {
    const raw = safeGetItem(keys[key]);
    if (!raw) continue;
    try {
      const parsed =
        key === "avatar" || key === "provider" ? raw : JSON.parse(raw);
      if (key === "appearance" && parsed && typeof parsed === "object" && !parsed.movement) {
        parsed.movement = "Máximo";
      }
      const candidate: PersonalSettings = { [key]: parsed };
      validateSettings(candidate);
      Object.assign(values, candidate);
    } catch {
      console.warn(`Preferência local "${key}" ignorada por estar inválida ou desatualizada.`);
    }
  }
  return values;
}
export function validateSettings(value: unknown): PersonalSettings {
  const invalid = new Error("Configurações pessoais inválidas no arquivo.");
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid;
  const settings = value as PersonalSettings;
  if (settings.monitoring !== undefined && !isMonitoring(settings.monitoring)) throw invalid;
  if (settings.showCalories !== undefined && typeof settings.showCalories !== "boolean") throw invalid;
  const {
    avatar,
    appearance: a,
    proposal: p,
    session,
    provider,
    accountName,
  } = settings;
  if (
    Object.keys(settings).some(
      (k) => !Object.hasOwn(keys, k) && k !== "accountName",
    )
  )
    throw invalid;
  if (
    accountName !== undefined &&
    (typeof accountName !== "string" || !accountName.trim())
  )
    throw invalid;
  if (
    avatar !== undefined &&
    !["care", "armor2", "tech", "speed", "laser", "chem", "kaiju"].includes(
      avatar,
    )
  )
    throw invalid;
  if (
    provider !== undefined &&
    !["gemini", "chat", "responses", "anthropic"].includes(provider)
  )
    throw invalid;
  if (
    a !== undefined &&
    (!a ||
      !["Claro", "Escuro", "Sistema"].includes(a.mode) ||
      !["Lima", "Azul", "Verde", "Roxo", "Laranja", "Vermelho"].includes(a.color) ||
      !["Mínimo", "Máximo", "Ultra"].includes(a.movement))
  )
    throw invalid;
  if (
    session !== undefined &&
    (!session ||
      typeof session.date !== "string" ||
      typeof session.id !== "string" ||
      !Number.isInteger(session.version))
  )
    throw invalid;
  if (
    p !== undefined &&
    (!p ||
      !["revisao_periodica", "replanejamento_perfil"].includes(
        p.triggerEvent,
      ) ||
      typeof p.reportMarkdown !== "string" ||
      typeof p.summaryDiffMarkdown !== "string" ||
      !validatePlanoAtivo(p.previousPlan, { enforceCatalog: false }).valid ||
      !validatePlanoAtivo(p.proposedPlan).valid ||
      (p.originalJson !== undefined
        ? typeof p.originalJson !== "string" || p.previousPlan.versao >= p.proposedPlan.versao
        : p.previousPlan.versao + 1 !== p.proposedPlan.versao))
  )
    throw invalid;
  return settings;
}

// Apply the non-database part before the transactional repository write. Restore
// the original values on any write error, including local storage quota errors.
export async function restoreSettings(
  settings: PersonalSettings | undefined,
  replace: boolean,
  save: () => Promise<void>,
) {
  if (!settings && !replace) return save();
  const effectiveSettings = settings ?? {};
  const before = new Map<string, string | null>();
  function put(key: string, value: string | null) {
    before.set(key, safeGetItem(key));
    if (value === null) {
      safeRemoveItem(key);
    } else if (!safeSetItem(key, value)) {
      throw new Error("Armazenamento local indisponível para restaurar preferências.");
    }
  }
  try {
    for (const key of Object.keys(keys) as (keyof typeof keys)[]) {
      let v = effectiveSettings[key];
      if (!replace && key === 'monitoring' && effectiveSettings.monitoring) {
        const raw = safeGetItem(keys.monitoring);
        if (raw) {
          try {
            const local: unknown = JSON.parse(raw);
            if (isMonitoring(local)) v = { ...local, ...effectiveSettings.monitoring };
          } catch {
            /* ignore corrupt local monitoring */
          }
        }
      }
      if (v !== undefined)
        put(keys[key], typeof v === "string" ? v : JSON.stringify(v));
      else if (replace) put(keys[key], null);
    }
    if (replace) {
      put(LAST_EXERCISE_KEY, null);
    }
    if (effectiveSettings.accountName && activeAccountId) {
      const accounts = listLocalAccounts().map((a) =>
        a.id === activeAccountId ? { ...a, name: effectiveSettings.accountName! } : a,
      );
      put(
        LOCAL_ACCOUNTS_KEY,
        JSON.stringify({ accounts, active: activeAccountId }),
      );
    }
    await save();
  } catch (error) {
    for (const [key, v] of [...before].reverse()) {
      if (v === null) safeRemoveItem(key);
      else safeSetItem(key, v);
    }
    throw error;
  }
  window.dispatchEvent(new Event("gymbay:restore-settings"));
}

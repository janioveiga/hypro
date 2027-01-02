import type { UserProfile } from "../types/logs";
import type { PlanoAtivo } from "../types/protocol";
import { DEFAULT_PROTOCOL_MODEL, DEFAULT_FAST_MODEL } from "../ai/geminiClient";
import { utcTimestampToLocalDateIso } from "../utils/timeAndId";
import { computeLevelFromXp } from "../engine/gamificationEngine";
import {
  createEmptyDatabaseSnapshot,
  type HyproDatabaseSnapshot as Snapshot,
} from "./types";

export type ExportScope = "complete" | "simple";
export type RestoreMode = "merge" | "replace";

export function periodEnding(end: string) {
  const start = new Date(end + "T00:00:00Z");
  if (
    !Number.isFinite(start.getTime()) ||
    start.toISOString().slice(0, 10) !== end
  )
    throw Error("Data de referência inválida.");
  start.setUTCDate(start.getUTCDate() - 19);
  return { start: start.toISOString().slice(0, 10), end };
}

function xpFromEvents(events: Snapshot["gamification_events"]) {
  const total_xp = events.reduce((sum, e) => sum + e.xp, 0);
  const dates = [...new Set(events.map((e) => e.date.slice(0, 10)))].sort();
  let current = 0,
    longest = 0,
    last = 0;
  for (const date of dates) {
    const time = Date.parse(date);
    current = time - last === 86400000 ? current + 1 : 1;
    longest = Math.max(longest, current);
    last = time;
  }
  return {
    ...createEmptyDatabaseSnapshot().gamification_state,
    total_xp,
    level: computeLevelFromXp(total_xp).level,
    current_streak_days: current,
    longest_streak_days: longest,
    last_active_date: dates.at(-1) ?? null,
  };
}

export function recentSnapshot(source: Snapshot, end: string): Snapshot {
  const { start } = periodEnding(end);
  const inside = (day: string) =>
    day.slice(0, 10) >= start && day.slice(0, 10) <= end;
  const insideTimestamp = (ts: string) => {
    const localDay = utcTimestampToLocalDateIso(ts);
    return localDay >= start && localDay <= end;
  };
  const dated = (row: { date: string }) => inside(row.date);
  const recent = createEmptyDatabaseSnapshot();
  // The protocol contains its own profile summary. Don't attach the separate
  // personal profile, previous plan documents, settings or queued photos.
  recent.plan_versions = source.plan_versions.filter((v) => v.is_active).map(({original_json: _original, ...v}) => v);
  recent.disabled_exercises = source.disabled_exercises;
  recent.clinical_flags = source.clinical_flags;
  recent.workout_sessions = source.workout_sessions.filter(dated);
  const sessions = new Set(recent.workout_sessions.map((w) => w.id));
  recent.exercise_executions = source.exercise_executions.filter((e) =>
    sessions.has(e.session_id),
  );
  const executions = new Set(recent.exercise_executions.map((e) => e.id));
  recent.set_logs = source.set_logs.filter((s) =>
    executions.has(s.exercise_execution_id),
  );
  recent.cardio_logs = source.cardio_logs.filter(dated);
  recent.sleep_logs = source.sleep_logs.filter(dated);
  recent.hydration_logs = source.hydration_logs.filter(dated);
  recent.daily_checkins = source.daily_checkins.filter(dated);
  recent.meal_logs = source.meal_logs.filter(dated);
  recent.meal_favorites = source.meal_favorites;
  recent.gamification_events = source.gamification_events.filter(dated);
  recent.gamification_state = xpFromEvents(recent.gamification_events);
  recent.avatar_insights = source.avatar_insights.filter((a) =>
    insideTimestamp(a.created_at),
  );
  const timer = source.active_timer;
  if (
    timer &&
    insideTimestamp(timer.started_at) &&
    (timer.kind === "cardio" ||
      recent.exercise_executions.some((e) =>
        timer.ref_id.startsWith(e.id + ":"),
      ))
  )
    recent.active_timer = timer;
  return recent;
}

// A partial check-in from another device must not erase a measurement
// already recorded here. Other records use null as a state (e.g. unpaused).
function keepMeasurements<T extends object>(existing: T, incoming: T): T {
  const result = { ...existing };
  for (const key of Object.keys(incoming) as (keyof T)[]) {
    if (incoming[key] != null || !(key in result)) result[key] = incoming[key];
  }
  return result;
}

function join<T extends object>(
  current: T[],
  incoming: T[],
  key: (record: T) => string,
  combine: (local: T, file: T) => T = (local, file) => ({ ...local, ...file }),
) {
  const map = new Map(current.map((r) => [key(r), r]));
  for (const row of incoming) {
    const id = key(row);
    const existing = map.get(id);
    map.set(id, existing ? combine(existing, row) : row);
  }
  return [...map.values()];
}
const id = (row: { id: string }) => row.id;
const day = (row: { date: string }) => row.date.slice(0, 10);
const exercise = (row: { exercicio_id: string }) => row.exercicio_id;
export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  const oldActive = a.plan_versions.find((p) => p.is_active);
  const newActive = b.plan_versions.find((p) => p.is_active);
  const chosen =
    oldActive && (!newActive || oldActive.version > newActive.version)
      ? oldActive
      : newActive;
  const rawPlans = join(a.plan_versions, b.plan_versions, id);
  const seenVersions = new Set<number>();
  let maxVersion = rawPlans.reduce((m, p) => Math.max(m, p.version), 0);
  const plans = rawPlans.map((p) => {
    let version = p.version;
    if (seenVersions.has(version)) {
      maxVersion += 1;
      version = maxVersion;
    }
    seenVersions.add(version);
    return {
      ...p,
      version,
      is_active: p.id === chosen?.id,
    };
  });
  if (
    a.active_timer &&
    b.active_timer &&
    (a.active_timer.kind !== b.active_timer.kind ||
      a.active_timer.ref_id !== b.active_timer.ref_id ||
      a.active_timer.started_at !== b.active_timer.started_at)
  )
    throw Error(
      "Há dois cronômetros diferentes. Finalize o atual antes de mesclar os dados.",
    );
  const events = join(a.gamification_events, b.gamification_events, id);
  const previous = a.gamification_state;
  const incoming = b.gamification_state;
  const combined = xpFromEvents(events);
  const sum = (rows: typeof events) => rows.reduce((n, e) => n + e.xp, 0);
  const total =
    combined.total_xp +
    Math.max(
      0,
      previous.total_xp - sum(a.gamification_events),
      incoming.total_xp - sum(b.gamification_events),
    );
  const isEmpty = (g: typeof previous, rows: typeof events) =>
    !rows.length && !g.total_xp && !g.badges.length && !g.last_active_date;
  const gamification_state = isEmpty(previous, a.gamification_events)
    ? incoming
    : isEmpty(incoming, b.gamification_events)
      ? previous
      : {
          // Older copies may retain streaks without the individual events.
          ...[previous, incoming].reduce((latest, state) => {
            if ((state.last_active_date ?? "") > (latest.last_active_date ?? "")) return state;
            if (state.last_active_date !== latest.last_active_date) return latest;
            return { ...latest, current_streak_days: Math.max(latest.current_streak_days, state.current_streak_days) };
          }, combined),
          total_xp: total,
          level: computeLevelFromXp(total).level,
          longest_streak_days: Math.max(
            combined.longest_streak_days,
            previous.longest_streak_days,
            incoming.longest_streak_days,
          ),
          badges: [...new Set([...previous.badges, ...incoming.badges])],
        };
  const old = a.user_profile, incomingProfile = b.user_profile;
  const profile = old && incomingProfile ? keepMeasurements(old, incomingProfile) : incomingProfile ?? old;
  if (old && incomingProfile && profile) {
    if (old.medidas_iniciais && incomingProfile.medidas_iniciais?.date === old.medidas_iniciais.date)
      profile.medidas_iniciais = keepMeasurements(old.medidas_iniciais, incomingProfile.medidas_iniciais);
    if (old.meta_objetivo && incomingProfile.meta_objetivo)
      profile.meta_objetivo = keepMeasurements(old.meta_objetivo, incomingProfile.meta_objetivo);
    if (old.duracao_por_dia_min && incomingProfile.duracao_por_dia_min)
      profile.duracao_por_dia_min = keepMeasurements(old.duracao_por_dia_min, incomingProfile.duracao_por_dia_min);
    if (!incomingProfile.preferencias_rotina) profile.preferencias_rotina = old.preferencias_rotina;
    if (!incomingProfile.equipamentos) profile.equipamentos = old.equipamentos;
  }
  return {
    user_profile: profile,
    plan_versions: plans,
    disabled_exercises: join(
      a.disabled_exercises,
      b.disabled_exercises,
      exercise,
    ),
    clinical_flags: join(a.clinical_flags, b.clinical_flags, exercise, (local, incoming) =>
      incoming.updated_at >= local.updated_at ? incoming : local
    ),
    workout_sessions: join(a.workout_sessions, b.workout_sessions, id),
    exercise_executions: join(a.exercise_executions, b.exercise_executions, id),
    set_logs: join(a.set_logs, b.set_logs, id),
    cardio_logs: join(a.cardio_logs, b.cardio_logs, id, keepMeasurements),
    meal_logs: join(a.meal_logs, b.meal_logs, id),
    meal_favorites: join(a.meal_favorites, b.meal_favorites, id),
    pending_ai_queue: join(a.pending_ai_queue, b.pending_ai_queue, id),
    hydration_logs: join(a.hydration_logs, b.hydration_logs, id),
    sleep_logs: join(a.sleep_logs, b.sleep_logs, day, keepMeasurements),
    daily_checkins: join(a.daily_checkins, b.daily_checkins, day, keepMeasurements),
    gamification_state,
    gamification_events: events,
    avatar_insights: join(a.avatar_insights, b.avatar_insights, id),
    progress_photos: join(a.progress_photos ?? [], b.progress_photos ?? [], id),
    active_timer: b.active_timer ?? a.active_timer,
  };
}

export function profileFromProtocol(
  plan: PlanoAtivo,
  nowIso: string,
): UserProfile {
  const pr = plan.perfil_resumo;
  return {
    id: "default",
    nome: "Atleta GymBay",
    idade: 0,
    sexo: pr.sexo ?? "outro",
    altura_cm: pr.altura_cm ?? null,
    peso_inicial_kg: pr.peso_referencia_kg ?? null,
    gordura_corporal_estimada_pct: pr.gordura_corporal_estimada_pct ?? null,
    objetivo_principal: pr.objetivo_principal,
    meta_objetivo: pr.meta_objetivo ?? null,
    nivel_experiencia: pr.nivel_experiencia,
    disponibilidade_dias_semana_lista: pr.disponibilidade_dias_semana_lista,
    duracao_sessao_min: pr.duracao_sessao_min,
    duracao_por_dia_min: pr.duracao_por_dia_min ?? null,
    janela_horario_preferencial: pr.janela_horario_preferencial ?? null,
    equipamentos: pr.equipamentos ?? "",
    restricoes_movimento: pr.restricoes_movimento ?? [],
    preferencias_rotina: "",
    intervalo_revisao_dias: plan.intervalo_revisao_dias ?? null,
    data_inicio_creatina: plan.estado_controle.data_inicio_creatina ?? null,
    usa_creatina:
      plan.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria
        .length > 0,
    modelo_agente_protocolo: DEFAULT_PROTOCOL_MODEL,
    modelo_assistente_rapido: DEFAULT_FAST_MODEL,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

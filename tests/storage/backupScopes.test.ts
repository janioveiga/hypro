import { afterEach, expect, it, vi } from "vitest";
import {
  WebHyproRepository,
  createEmptyDatabaseSnapshot,
  exportBackupJson,
  validateAndImportBackupJson,
  type HyproDatabaseSnapshot,
} from "@/core/storage";
import { keys } from "@/core/storage/profileSettings";
import { createValidSamplePlan } from "../fixtures/samplePlan";
import { mergeSnapshots, recentSnapshot } from "@/core/storage/backupScopes";
const repo = () => new WebHyproRepository({ forceMemory: true });
const end = "2027-01-10";
const dates = ["2026-12-21", "2026-12-22", end, "2027-01-11"];
const water = (date: string) => ({
  id: date,
  date,
  logged_at: date + "T12:00:00Z",
  agua_ml: 300,
  modo_registro: "copos" as const,
});
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
it("limits simple export to 20 local dates inclusive, one plan and related rows", async () => {
  const db = repo();
  const source = createEmptyDatabaseSnapshot();
  source.hydration_logs = dates.map(water);
  source.plan_versions = [1, 2].map((n) => ({
    id: "pv" + n,
    version: n,
    schema_version: "1.1.0",
    is_active: n === 2,
    created_at: "2026-10-11T12:00:00Z",
    next_review_date: end,
    trigger_event: "planejamento_inicial",
    plan_json: JSON.stringify({ ...createValidSamplePlan(), versao: n }),
    report_markdown: null,
    summary_diff_markdown: null,
  }));
  source.pending_ai_queue = [
    {
      id: "photo",
      type: "meal_photo",
      target_date: end,
      text_prompt: null,
      image_base64: "fakephoto",
      mime_type: "image/png",
      status: "pending",
      error_message: null,
      created_at: end + "T12:00:00Z",
    },
  ];
  await db.replaceAllData(source);
  localStorage.setItem(keys.avatar, "tech");
  const full = await exportBackupJson(db);
  const simple = await exportBackupJson(db, "simple", end);
  expect(JSON.parse(full).settings.avatar).toBe("tech");
  expect(JSON.parse(full).data).toEqual({
    ...source,
    plan_versions: source.plan_versions.map((row) => ({
      ...row,
      original_json: null,
    })),
  });
  const completeCopy = repo();
  await validateAndImportBackupJson(completeCopy, full);
  expect(await completeCopy.exportSnapshot()).toEqual(source);
  const result = JSON.parse(simple);
  expect(result.settings).toBeUndefined();
  expect(result.period).toEqual({ start: dates[1], end });
  expect(result.data.plan_versions).toEqual([source.plan_versions[1]]);
  expect(result.data.hydration_logs).toEqual(source.hydration_logs.slice(1, 3));
  expect(simple).not.toContain("fakephoto");
  const restored = repo();
  await validateAndImportBackupJson(restored, simple);
  expect((await restored.getActivePlanVersion())?.version).toBe(2);
  expect(await restored.getUserProfile()).toBeTruthy();
  await expect(
    validateAndImportBackupJson(db, simple, "replace"),
  ).rejects.toThrow();
  expect(await db.exportSnapshot()).toEqual(source);
});
it("uses workout dates for related exercises and sets even if a session crosses midnight", () => {
  const data = {
    ...createEmptyDatabaseSnapshot(),
    workout_sessions: dates.map((date) => ({ id: date, date })),
    exercise_executions: dates.map((date) => ({
      id: "e" + date,
      session_id: date,
    })),
    set_logs: dates.map((date) => ({
      id: "s" + date,
      exercise_execution_id: "e" + date,
    })),
  } as HyproDatabaseSnapshot;
  expect(recentSnapshot(data, end).set_logs.map((s) => s.id)).toEqual(
    dates.slice(1, 3).map((d) => "s" + d),
  );
});
it("merges old and new backups repeatedly without losing other days or adding XP twice", async () => {
  const source = repo(),
    target = repo();
  await target.saveHydrationLog(water(dates[0]));
  await source.saveHydrationLog(water(end));
  for (const [db, i] of [
    [source, 2],
    [target, 0],
  ] as const) {
    const date = dates[i];
    await db.addGamificationEvent({
      id: date,
      date,
      category: "hidratacao",
      created_at: water(date).logged_at,
      xp: 5,
      precision_bonus: false,
      label: "Água",
    });
    await db.saveGamificationState({
      ...(await db.getGamificationState()),
      total_xp: 5,
      last_active_date: date,
    });
    await db.saveSleepLog({
      id: "sleep" + i,
      date: end,
      horas_sono: 7 + i,
      qualidade_sono: 3,
      observacao: null,
    });
  }
  const simple = await exportBackupJson(source, "simple", end);
  const legacy = JSON.parse(await exportBackupJson(source));
  delete legacy.scope;
  delete legacy.settings;
  for (const raw of [simple, simple, JSON.stringify(legacy)]) {
    await validateAndImportBackupJson(target, raw);
    expect(await target.getHydrationLogs()).toHaveLength(2);
    expect(await target.getSleepLogs()).toHaveLength(1);
    expect((await target.getGamificationState()).total_xp).toBe(10);
  }
});
it("leaves local settings and data intact after a failed restore or conflicting active timers", async () => {
  const db = repo();
  await db.saveHydrationLog(water(end));
  const raw = JSON.parse(await exportBackupJson(repo()));
  raw.settings = { avatar: "tech" };
  localStorage.setItem(keys.avatar, "laser");
  vi.spyOn(db, "replaceAllData").mockRejectedValueOnce(Error("indisponível"));
  await expect(
    validateAndImportBackupJson(db, JSON.stringify(raw)),
  ).rejects.toThrow("indisponível");
  expect(localStorage.getItem(keys.avatar)).toBe("laser");
  expect(await db.getHydrationLogs()).toHaveLength(1);
  const timer = {
    kind: "cardio" as const,
    ref_id: "one",
    started_at: water(end).logged_at,
    paused_at: null,
    accumulated_paused_ms: 0,
    target_sec: 900,
  };
  const snap = await db.exportSnapshot();
  expect(() =>
    mergeSnapshots(
      { ...snap, active_timer: timer },
      { ...snap, active_timer: { ...timer, ref_id: "two" } },
    ),
  ).toThrow("cronômetros");
});

it("preserves complementary measurements and legacy streaks when merging the same day", () => {
  const a = createEmptyDatabaseSnapshot();
  const b = createEmptyDatabaseSnapshot();
  const row = {
    id: "one", date: end, fadiga_1_5: null, nota_excecao_tipo: "nenhuma" as const,
    nota_excecao_texto: null, creatina_tomada: false, peso_jejum_kg: 60, cintura_cm: null
  };
  a.daily_checkins.push(row);
  b.daily_checkins.push({...row, id:"two", fadiga_1_5:3, creatina_tomada:null, peso_jejum_kg:null, cintura_cm:70});
  a.gamification_state = {...a.gamification_state, last_active_date:end, current_streak_days:5, longest_streak_days:8, total_xp:10};
  b.gamification_state = {...a.gamification_state};
  const restored = mergeSnapshots(a,b);
  expect(restored.daily_checkins).toEqual([{...row,id:"two",fadiga_1_5:3,cintura_cm:70}]);
  expect(restored.gamification_state).toEqual(a.gamification_state);
});

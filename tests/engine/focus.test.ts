import { it, expect } from "vitest";
import { progress, weeklyFocus } from "@/core/engine/focus";
import { createDemoPlanoAtivoV1_1 } from "@/core/catalog/demoPlan";
import type { BayGymState } from "@/state/useBayGymStore";
it("qualifies exactly four out of five and excludes days without targets", () => {
  const items = {
    Treino: true,
    Cardio: true,
    Água: true,
    Sono: false,
    Creatina: false,
  };
  expect(progress(items)).toMatchObject({ fraction: 0.6, qualified: false });
  expect(progress({ ...items, Sono: true })).toMatchObject({
    fraction: 0.8,
    qualified: true,
  });
  expect(progress({})).toMatchObject({ fraction: null, qualified: false });
});
it("uses only elapsed plan days, with separate denominators and live updates", () => {
  const plan = createDemoPlanoAtivoV1_1("2026-12-29");
  const state = {
    todayIso: "2026-12-30",
    planVersions: [{ created_at: "2026-12-29T12:00:00", is_active: true }],
    activePlan: plan,
    workoutSessions: [],
    recentCheckins: [],
    recentSleepLogs: [],
    allHydrationLogs: [{ date: "2026-12-29", agua_ml: 4000 }],
    allCardioLogs: [],
  } as unknown as BayGymState;
  const result = weeklyFocus(state);
  expect(result.days.filter((d) => d.total)).toHaveLength(2);
  expect(result.average).toBe(0.5 / result.days[1].total);
  state.allHydrationLogs = [];
  expect(weeklyFocus(state).average).toBe(0);
});

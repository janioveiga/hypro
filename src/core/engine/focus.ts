import type { BayGymState } from "@/state/useBayGymStore";
import type { PlanoAtivo } from "../types/protocol";
import { resolveDailyPlan } from "./planResolver";

export function progress(items: Record<string, boolean>) {
  const total = Object.keys(items).length,
    done = Object.values(items).filter(Boolean).length;
  return {
    items,
    total,
    done,
    fraction: total ? done / total : null,
    qualified: total > 0 && done * 5 >= 4 * total,
  };
}
export type WeeklyFocusState = Pick<
  BayGymState,
  | "todayIso"
  | "planVersions"
  | "activePlan"
  | "workoutSessions"
  | "allCardioLogs"
  | "allHydrationLogs"
  | "recentSleepLogs"
  | "recentCheckins"
> & {
  userProfile?: BayGymState["userProfile"];
};

export function weeklyFocus(state: WeeklyFocusState) {
  const today = new Date(state.todayIso + "T12:00:00Z");
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * 86400000;
  const plans = state.planVersions
    .map((v) => {
      const d = new Date(v.created_at);
      const start = [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
      ].join("-");
      return { start, v };
    })
    .sort(
      (a, b) => b.start.localeCompare(a.start) || b.v.version - a.v.version,
    );
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday + i * 86400000).toISOString().slice(0, 10);
    const entry = plans.find((p) => p.start <= date);
    const items: Record<string, boolean> = {};
    if (date <= state.todayIso && entry) {
      const plan: PlanoAtivo =
        entry.v.is_active && state.activePlan
          ? state.activePlan
          : JSON.parse(entry.v.plan_json);
      const day = resolveDailyPlan(plan, date);
      if (day.session)
        items.Treino = state.workoutSessions.some(
          (w) => w.date.slice(0, 10) === date && w.status === "completed",
        );
      if (
        day.cardioPrescribedToday &&
        day.cardioPrescription.duracao_sessao_min > 0
      )
        items.Cardio =
          state.allCardioLogs
            .filter((c) => c.date.slice(0, 10) === date)
            .reduce(
              (a, c) => a + c.duracao_real_seg + c.tempo_prolongado_seg,
              0,
            ) >=
          day.cardioPrescription.duracao_sessao_min * 60;
      if (day.hydrationMetaMl > 0)
        items.Água =
          state.allHydrationLogs
            .filter((h) => h.date.slice(0, 10) === date)
            .reduce((a, h) => a + h.agua_ml, 0) >= day.hydrationMetaMl;
      if (day.sleepMeta.min > 0)
        items.Sono = state.recentSleepLogs.some(
          (s) => s.date.slice(0, 10) === date && s.horas_sono >= day.sleepMeta.min,
        );
      const creatineStart =
        state.userProfile?.data_inicio_creatina ??
        plan.estado_controle.data_inicio_creatina;
      if (
        day.supplements.length &&
        (!creatineStart || creatineStart.slice(0, 10) <= date)
      )
        items.Creatina = state.recentCheckins.some(
          (c) => c.date.slice(0, 10) === date && c.creatina_tomada,
        );
    }
    return { date, ...progress(items) };
  });
  const valid = days.filter((d) => d.total);
  return {
    days,
    average: valid.length
      ? valid.reduce((sum, d) => sum + (d.fraction ?? 0), 0) / valid.length
      : null,
  };
}

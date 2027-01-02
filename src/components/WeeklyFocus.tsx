import { Expand } from "./Expand";
import { useMemo, useState } from "react";
import { Check, Circle, CircleCheck } from "lucide-react";
import { timing } from "./movement";
import { DataFade } from "./DataFade";
import { AnimatePresence, motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { weeklyFocus } from "@/core/engine/focus";
import { useBayGymStore } from "@/state/useBayGymStore";
export function WeeklyFocus() {
  const state = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      userProfile: s.userProfile,
      planVersions: s.planVersions,
      activePlan: s.activePlan,
      workoutSessions: s.workoutSessions,
      allCardioLogs: s.allCardioLogs,
      allHydrationLogs: s.allHydrationLogs,
      recentSleepLogs: s.recentSleepLogs,
      recentCheckins: s.recentCheckins,
    }))
  );
  const { days, average } = useMemo(
    () => weeklyFocus(state),
    [
      state.todayIso,
      state.userProfile,
      state.planVersions,
      state.activePlan,
      state.workoutSessions,
      state.allCardioLogs,
      state.allHydrationLogs,
      state.recentSleepLogs,
      state.recentCheckins,
    ]
  );
  const [selected, pick] = useState("");
  const day =
    days.find((d) => d.date === selected) ??
    days.find((d) => d.date === state.todayIso)!;
  return (
    <section className="gb-focus bay-card" aria-label="Foco da semana">
      <div className="gb-score">
        <div className="focus-ring">
          <svg
            width="108"
            height="108"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="43"
              fill="none"
              strokeWidth="10"
              stroke="var(--tint)"
            />
            <motion.circle
              cx="50"
              cy="50"
              r="43"
              fill="none"
              stroke="var(--brand)"
              strokeWidth="10"
              strokeLinecap="round"
              transform="rotate(-90 50 50)"
              transition={timing("data")}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: average ?? 0 }}
            />
          </svg>

          <strong aria-live="polite">
            <DataFade
              value={average === null ? "—" : Math.round(average * 100) + "%"}
            />
          </strong>
        </div>
        <div className="focus-title">
          <h2>Foco da semana</h2>
          <p>Dias com pelo menos 80% do protocolo</p>
        </div>
      </div>
      <div className="gb-week">
        <div>
          {days.map((d, i) => (
            <button
              key={d.date}
              disabled={!d.total}
              data-today={d.date === state.todayIso ? "true" : undefined}
              data-qualified={d.qualified ? "true" : undefined}
              aria-expanded={selected === d.date}
              onClick={() => pick(selected === d.date ? "" : d.date)}
              aria-label={
                d.date.split("-").reverse().join("/") +
                (d.total ? " · " + d.done + " de " + d.total : " · Sem metas")
              }
            >
              {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"][i]}
              <span>
                {d.qualified ? <Check size={17} /> : d.date.slice(-2)}
              </span>
            </button>
          ))}
        </div>
        <Expand>
          {selected === day.date && (
            <AnimatePresence initial={false} mode="wait">
              <motion.footer
                key={day.date}
                aria-live="polite"
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: {
                    ...timing("page"),
                    duration: timing("page").duration * 0.65,
                  },
                }}
                exit={{
                  opacity: 0,
                  transition: {
                    ...timing("page"),
                    duration: timing("page").duration * 0.35,
                  },
                }}
              >
                {Object.entries(day.items).map(([key, ok]) => {
                  const Icon = ok ? CircleCheck : Circle;
                  return (
                    <span key={key} data-ok={ok}>
                      <Icon
                        size={15}
                        aria-label={ok ? "Cumprido" : "Pendente"}
                      />
                      {key}
                    </span>
                  );
                })}
              </motion.footer>
            </AnimatePresence>
          )}
        </Expand>
      </div>
    </section>
  );
}

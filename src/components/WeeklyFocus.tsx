import { Expand } from "./Expand";
import { useState } from "react";
import { Check, Circle, CircleCheck, CalendarCheck } from "lucide-react";
import { motion } from "framer-motion";
import { weeklyFocus } from "@/core/engine/focus";
import { useBayGymStore } from "@/state/useBayGymStore";
export function WeeklyFocus() {
  const state = useBayGymStore();
  const { days, average } = weeklyFocus(state);
  const [selected, pick] = useState("");
  const day =
    days.find((d) => d.date === selected) ??
    days.find((d) => d.date === state.todayIso)!;
  return (
    <section className="gb-focus bay-card" aria-label="Foco da semana">
      <div className="gb-score">
        <svg width="108" height="108" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="49" fill="var(--tint)" />
          <motion.circle
            cx="50"
            cy="50"
            r="25"
            fill="none"
            stroke="var(--brand)"
            strokeWidth="50"
            transform="rotate(-90 50 50)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: average ?? 0 }}
          />
        </svg>
        <div>
          <h2>Foco da semana</h2>
          <strong aria-live="polite">
            {average === null ? "—" : Math.round(average * 100) + "%"}
          </strong>
        </div>
      </div>
      <div className="gb-week">
        <p>
          <CalendarCheck size={19} /> Dias com pelo menos 80% do protocolo
        </p>
        <div>
          {days.map((d, i) => (
            <button
              key={d.date}
              disabled={!d.total}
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
            <footer key={day.date} aria-live="polite">
              {Object.entries(day.items).map(([key, ok]) => {
                const Icon = ok ? CircleCheck : Circle;
                return (
                  <span key={key} data-ok={ok}>
                    <Icon size={15} aria-label={ok ? "Cumprido" : "Pendente"} />
                    {key}
                  </span>
                );
              })}
            </footer>
          )}
        </Expand>
      </div>
    </section>
  );
}

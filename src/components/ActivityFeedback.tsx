import { timing, shift, useMotionOff } from '@/components/movement';
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Droplets, Utensils, Moon, HeartPulse } from "lucide-react";

type Notice = {
  kind: "water" | "meal" | "sleep" | "cardio";
  text: string;
  detail: string;
};

/** Announces only successful user-initiated logging actions, never store hydration or imports. */
export function ActivityFeedback() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const reduced = useMotionOff();
  useEffect(() => {
    const onSuccess = (event: Event) => {
      const data = (
        event as CustomEvent<{
          kind: Notice["kind"];
          value: string | number;
          goal?: number;
        }>
      ).detail;
      const labels = {
        water: "Hidratação registrada",
        meal: "Refeição registrada",
        sleep: "Sono registrado",
        cardio: "Cardio concluído",
      };
      const unit =
        data.kind === "water"
          ? "mililitros"
          : data.kind === "sleep"
            ? "horas"
            : data.kind === "cardio"
              ? "minutos"
              : "";
      setNotice({
        kind: data.kind,
        text: labels[data.kind],
        detail: `${data.value} ${unit}${data.goal ? ` de ${data.goal} ${unit}` : ""}`,
      });
    };
    window.addEventListener("baygym:activity-success", onSuccess);
    return () =>
      window.removeEventListener("baygym:activity-success", onSuccess);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const Icon = {
    water: Droplets,
    meal: Utensils,
    sleep: Moon,
    cardio: HeartPulse,
  }[notice?.kind ?? "water"];
  return (
    <AnimatePresence>
      {notice && (
        <motion.div
          exit={{ opacity: 0, y: shift() }}
          role="status"
          aria-live="polite"
          initial={reduced ? {opacity:0} : { opacity: 0, y: shift(), scale: 0.98 }}
          transition={timing("menu")}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          key={notice.kind + notice.detail}
          data-notice={notice.kind}
          className="activity-success fixed bottom-24 right-4 z-50 flex items-center gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-xl"
        >
          <motion.span
            animate={
              reduced
                ? undefined
                : { scale: [1, 1.05, 1] }
            }
            transition={timing("win")}
            className="notice-art"
          >
            <Icon size={24} />
            <span aria-hidden="true" className="text-xs">
              {notice.kind === "water"
                ? "° · °"
                : notice.kind === "sleep"
                  ? "✦ ✧"
                  : notice.kind === "meal"
                    ? "◯"
                    : "· · ·"}
            </span>
          </motion.span>
          <span>
            <strong className="block text-sm text-slate-900">
              {notice.text}
            </strong>
            <span className="text-xs text-slate-600">{notice.detail}</span>
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setNotice(null)}
            className="ml-2 text-slate-500"
          >
            ×
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { flushSync } from "react-dom";
import { motionMs } from "./movement";

const positions = [
  "treino",
  "historico",
  "cardio",
  "macros",
  "agua",
  "sono",
  "checkin",
  "metricas",
  "protocolo",
  "perfil",
  "biblioteca",
];
let current: ViewTransition | undefined;
let sequence = 0;

// Never queue navigation behind an outgoing page. A skipped transition can
// still invoke its pending callback, so only the newest request may commit.
export function switchPage(from: string, to: string, change: () => void, scrollTop = 0) {
  const id = ++sequence;
  current?.skipTransition();
  const commit = () => {
    if (id !== sequence) return;
    change();
    if (typeof document !== "undefined") document.documentElement.scrollTop = scrollTop;
  };
  if (
    from === to ||
    typeof document === "undefined" ||
    !document.startViewTransition ||
    !motionMs() ||
    document.hidden ||
    !document.querySelector("main[data-view]:not([hidden])")
  ) {
    commit();
    return;
  }
  const root = document.documentElement;
  root.dataset.pageTransition =
    positions.indexOf(to) < positions.indexOf(from) ? "back" : "next";
  try {
    const transition = document.startViewTransition(() => {
      flushSync(commit);
      if (sequence === id)
        document
          .querySelector("main[data-view]:not([hidden])")
          ?.setAttribute("data-transitioned", "");
    });
    current = transition;
    void transition.ready.catch(() => {});
    const done = () => {
      if (current === transition) {
        current = undefined;
        delete root.dataset.pageTransition;
      }
    };
    void transition.finished.then(done, done);
  } catch {
    current = undefined;
    delete root.dataset.pageTransition;
    commit();
  }
}

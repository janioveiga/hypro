import { useEffect, useState, useSyncExternalStore } from "react";
import { MotionGlobalConfig } from "framer-motion";
import autoAnimate from "@formkit/auto-animate";

export const levels = ["Mínimo", "Máximo", "Ultra"] as const;
export type Level = (typeof levels)[number];
const system = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const observers = new Set<() => void>();
let selected: Level = "Máximo";
// Keep the serialized keys compatible with backups and existing accounts.
export const levelNames = { Mínimo: "Leve", Máximo: "Médio", Ultra: "Máximo" };
const tokens = {
  Mínimo: {
    page: 120,
    data: 100,
    container: 140,
    menu: 130,
    press: 90,
    snap: 100,
    win: 140,
    expand: 130,
    shift: 0,
    scale: 1,
    bounce: 0,
  },
  Máximo: {
    page: 210,
    data: 160,
    container: 290,
    menu: 250,
    press: 110,
    snap: 190,
    win: 310,
    expand: 210,
    shift: 8,
    scale: 0.97,
    bounce: 0.055,
  },
  Ultra: {
    page: 235,
    data: 180,
    container: 345,
    menu: 275,
    press: 125,
    snap: 210,
    win: 370,
    expand: 235,
    shift: 10,
    scale: 0.97,
    bounce: 0.09,
  },
};
const durations = [
  "page",
  "data",
  "container",
  "menu",
  "press",
  "snap",
  "win",
  "expand",
] as const;
type Action = (typeof durations)[number];
const curve: [number, number, number, number] = [0.2, 0, 0, 1];
export const easing = "cubic-bezier(" + curve.join(",") + ")";
// Keep one snapshot per media change. Reading MediaQueryList.matches in
// render can force style recalculation while the change event is pending.
let reduced = !!system?.matches;
export const systemReduced = () => reduced;
export const motionLevel = () => (systemReduced() ? "Mínimo" : selected);
const values = () => tokens[motionLevel()];
export const shift = () => values().shift;
export const motionMs = (action: Action = "expand") =>
  systemReduced() ? 0 : values()[action];
export const timing = (action: Action) => ({
  duration: motionMs(action) / 1000,
  ease: curve,
});
export const celebration = () =>
  shift()
    ? {
        type: "spring" as const,
        duration: motionMs("win") / 1000,
        bounce: values().bounce,
      }
    : timing("win");
export function exitMenu(dialog: HTMLDialogElement) {
  return dialog.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(" + shift() + "px)" },
    ],
    { duration: motionMs("menu"), easing },
  );
}

function apply() {
  const root = document.documentElement;
  const off = systemReduced();
  root.dataset.motion = off
    ? "off"
    : { Mínimo: "light", Máximo: "standard", Ultra: "ultra" }[selected];
  for (const name of durations)
    root.style.setProperty("--time-" + name, motionMs(name) + "ms");
  root.style.setProperty("--press-scale", String(values().scale));
  root.style.setProperty("--menu-offset", shift() + "px");
  root.style.setProperty("--curve", easing);
  root.style.setProperty("--motion", motionMs() + "ms");
  MotionGlobalConfig.skipAnimations = off;
  if (off)
    document.getAnimations?.().forEach((a) => {
      if (
        a.playState === "running" &&
        a.playbackRate !== 0 &&
        a.effect?.getComputedTiming().endTime !== Infinity
      )
        a.finish();
    });
  observers.forEach((fn) => fn());
}
export function setMotionLevel(level: Level) {
  selected = level;
  apply();
}
function syncMotionPreference(event?: MediaQueryListEvent) {
  const next = event?.matches ?? !!system?.matches;
  if (next !== reduced) {
    reduced = next;
    apply();
  }
}
system?.addEventListener?.("change", syncMotionPreference);
if (typeof window !== "undefined") {
  // Android can suspend the WebView while the system preference changes.
  window.addEventListener("pageshow", () => syncMotionPreference());
  window.addEventListener("focus", () => syncMotionPreference());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) syncMotionPreference();
  });
}
function subscribe(fn: () => void) {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}
export function useMotionLevel() {
  const level = useSyncExternalStore(subscribe, () =>
    systemReduced() ? "off" : selected,
  );
  return level === "off" ? "Mínimo" : level;
}
export function useMotionOff() {
  return useMotionLevel() === "Mínimo";
}

// Only observe the list itself. Charts and timers should not reanimate on every tick.
export function useListMotion() {
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const level = useMotionLevel();
  useEffect(() => {
    if (
      !list ||
      level === "Mínimo" ||
      typeof ResizeObserver === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      !list.animate
    )
      return;
    const controller = autoAnimate(list, {
      duration: motionMs("snap"),
      easing,
    });
    return () => controller.destroy?.();
  }, [list, level]);
  return setList;
}

// Enhancement only. An interrupted transition or an unavailable chunk must never hide content.
export function useSequence<T extends HTMLElement>(
  element: React.RefObject<T | null>,
  selector: string,
  change: string | number,
) {
  const level = useMotionLevel();
  useEffect(() => {
    const container = element.current;
    if (
      level !== "Ultra" ||
      !container ||
      typeof requestAnimationFrame === "undefined"
    )
      return;
    let disposed = false;
    let restore: (() => void) | undefined;
    void import("animejs")
      .then(({ animate, stagger }) => {
        if (disposed || !container.isConnected || motionLevel() !== "Ultra")
          return;
        const items = Array.from(
          container.querySelectorAll<HTMLElement>(selector),
        ).slice(0, 4);
        if (!items.length) return;
        const animation = animate(items, {
          translateY: [shift() / 2, 0],
          scale: [0.985, 1],
          duration: motionMs(),
          delay: stagger(12),
          ease: "out(4)",
        });
        restore = () => animation.revert();
      })
      .catch(() => {
        /* The underlying controls stay available offline. */
      });
    return () => {
      disposed = true;
      restore?.();
    };
  }, [element, level, selector, change]);
}

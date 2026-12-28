import { useEffect, useState, useSyncExternalStore } from "react";
import { MotionGlobalConfig } from "framer-motion";
import autoAnimate from "@formkit/auto-animate";

export const levels = ["Mínimo", "Máximo", "Ultra"] as const;
export type Level = (typeof levels)[number];
const system = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const observers = new Set<() => void>();
let selected: Level = "Máximo";
export const easing = "cubic-bezier(.23,.82,.27,1)";
export const motionLevel = () => (system?.matches ? "Mínimo" : selected);
export const motionMs = () =>
  ({ Mínimo: 0, Máximo: 350, Ultra: 430 })[motionLevel()];

function apply() {
  const root = document.documentElement;
  const off = motionLevel() === "Mínimo";
  root.dataset.motion = off
    ? "off"
    : selected === "Ultra"
      ? "ultra"
      : "standard";
  root.style.setProperty("--motion", motionMs() + "ms");
  MotionGlobalConfig.skipAnimations = off;
  if (off)
    document.getAnimations?.().forEach((a) => {
      if (
        a.playState === "running" && a.playbackRate !== 0 &&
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
system?.addEventListener?.("change", apply);
function subscribe(fn: () => void) {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}
export function useMotionLevel() {
  return useSyncExternalStore(subscribe, motionLevel);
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
    const controller = autoAnimate(list, { duration: motionMs(), easing });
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
        ).slice(0, 8);
        if (!items.length) return;
        const animation = animate(items, {
          translateY: [10, 0],
          scale: [0.985, 1],
          duration: motionMs(),
          delay: stagger(38),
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

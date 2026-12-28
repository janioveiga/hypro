import type { PointerEvent } from "react";

// Leave touch, wheel, scrollbar, form controls and keyboard to the platform.
export function startSettingsDrag(event: PointerEvent<HTMLDivElement>) {
  if (
    event.pointerType !== "mouse" ||
    event.button !== 0 ||
    (event.target as Element).closest(
      "button,input,textarea,select,label,summary,a,[role=option],[role=listbox],[contenteditable]",
    )
  )
    return;
  const el: HTMLDivElement = event.currentTarget;
  if (event.clientX - el.getBoundingClientRect().left >= el.clientWidth) return;
  const { pointerId, clientY } = event;
  const initial = el.scrollTop;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const end = () => {
    controller.abort();
    el.classList.remove("dragging");
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  };
  el.setPointerCapture(pointerId);
  el.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointerId) return;
      if (!(e.buttons & 1)) return end();
      const distance = clientY - e.clientY;
      if (Math.abs(distance) < 5 && !el.classList.contains("dragging")) return;
      el.classList.add("dragging");
      el.scrollTop = initial + distance;
    },
    options,
  );
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    el.addEventListener(type, end, options);
  window.addEventListener("blur", end, options);
}

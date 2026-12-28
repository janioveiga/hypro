// One pending frame per canvas. Don't restart a hidden canvas on tab focus.
export function visibleFrames(
  element: HTMLElement,
  draw: () => boolean,
  resume: () => void,
) {
  let visible = true;
  let scheduled: number | undefined;
  let disposed = false;
  function request() {
    if (!disposed && visible && !document.hidden && scheduled === undefined)
      scheduled = requestAnimationFrame(frame);
  }
  function frame() {
    scheduled = undefined;
    if (!disposed && visible && !document.hidden && draw()) request();
  }
  function sync() {
    if (scheduled !== undefined) cancelAnimationFrame(scheduled);
    scheduled = undefined;
    if (visible && !document.hidden) {
      resume();
      request();
    }
  }
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver((entries) => {
          const next = entries.at(-1)?.isIntersecting ?? false;
          if (visible !== next) {
            visible = next;
            sync();
          }
        });
  observer?.observe(element);
  document.addEventListener("visibilitychange", sync);
  request();
  return {
    request,
    dispose() {
      disposed = true;
      if (scheduled !== undefined) cancelAnimationFrame(scheduled);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    },
  };
}

import { useEffect, useReducer } from 'react';

// The clock is only a repaint signal. The source of truth is always the saved timestamp.
export function useVisibleClock(origin: number | null, unit = 1000) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (origin == null || !Number.isFinite(origin)) return;
    let handle: number | undefined;
    function schedule() {
      window.clearTimeout(handle);
      if (document.hidden) return;
      const elapsed = Date.now() - origin!;
      handle = window.setTimeout(tick, unit - (elapsed % unit));
    }
    function tick() {
      if (!document.hidden) refresh();
      schedule();
    }
    schedule();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('baygym:app-resume', tick);
    return () => {
      window.clearTimeout(handle);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('baygym:app-resume', tick);
    };
  }, [origin, unit]);
  return Date.now();
}

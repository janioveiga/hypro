import { useEffect } from 'react';

interface WakeLockSentinelLike {
  released?: boolean;
  release(): Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinelLike>;
  };
}

/**
 * Keeps the device screen awake while active workout/rest/cardio timers are running.
 * Gracefully no-ops in environments without Screen Wake Lock support.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let sentinel: WakeLockSentinelLike | null = null;
    let requesting = false;

    const release = () => {
      const current = sentinel;
      sentinel = null;
      if (current && !current.released) {
        void current.release().catch(() => {});
      }
    };

    const request = async () => {
      if (disposed || requesting || document.hidden) return;
      if (sentinel && !sentinel.released) return;
      const wl = (navigator as NavigatorWithWakeLock).wakeLock;
      if (!wl || typeof wl.request !== 'function') return;
      requesting = true;
      try {
        const next = await wl.request('screen');
        if (disposed || document.hidden) {
          void next.release().catch(() => {});
          return;
        }
        sentinel = next;
      } catch {
        sentinel = null;
      } finally {
        requesting = false;
      }
    };

    const onVisibility = () => {
      if (document.hidden) release();
      else void request();
    };

    const onResume = () => {
      void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('baygym:app-resume', onResume);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('baygym:app-resume', onResume);
      release();
    };
  }, [active]);
}

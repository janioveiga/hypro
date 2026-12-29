import { useMemo, useSyncExternalStore } from 'react';
import {
  defaults,
  isMonitoring,
  type Monitoring,
} from '@/core/storage/monitoring';
import { keys } from '@/core/storage/profileSettings';

const changed = 'gymbay:monitoring';
function subscribe(refresh: () => void) {
  const events = ['storage', 'gymbay:restore-settings', changed];
  for (const event of events) window.addEventListener(event, refresh);
  return () => {
    for (const event of events) window.removeEventListener(event, refresh);
  };
}

function read() {
  try {
    return localStorage.getItem(keys.monitoring);
  } catch {
    return null;
  }
}

export function useMonitoring(): Monitoring {
  const raw = useSyncExternalStore(subscribe, read);
  return useMemo(() => {
    try {
      const saved: unknown = raw && JSON.parse(raw);
      return isMonitoring(saved) ? { ...defaults, ...saved } : defaults;
    } catch {
      return defaults;
    }
  }, [raw]);
}

export function saveMonitoring(next: Monitoring) {
  localStorage.setItem(keys.monitoring, JSON.stringify(next));
  window.dispatchEvent(new Event(changed));
}

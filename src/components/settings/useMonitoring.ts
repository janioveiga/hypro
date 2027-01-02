import { useMemo, useSyncExternalStore } from 'react';
import {
  defaults,
  isMonitoring,
  type Monitoring,
} from '@/core/storage/monitoring';
import { keys } from '@/core/storage/profileSettings';
import { safeGetItem, safeSetItem } from '@/core/utils/safeStorage';

const changed = 'gymbay:monitoring';
function subscribe(refresh: () => void) {
  const events = ['storage', 'gymbay:restore-settings', changed];
  for (const event of events) window.addEventListener(event, refresh);
  return () => {
    for (const event of events) window.removeEventListener(event, refresh);
  };
}

function read() {
  return safeGetItem(keys.monitoring);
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
  if (!safeSetItem(keys.monitoring, JSON.stringify(next))) {
    throw new Error('Não foi possível salvar as preferências de monitoramento.');
  }
  window.dispatchEvent(new Event(changed));
}

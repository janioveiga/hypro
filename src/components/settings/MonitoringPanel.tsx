import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import {
  indicators,
  type Indicator,
  type Monitoring,
} from '@/core/storage/monitoring';
import { useMonitoring, saveMonitoring } from './useMonitoring';
import './monitoring.css';

const groups: { title: string; keys: Indicator[] }[] = [
  {
    title: 'Hoje',
    keys: ['focusToday', 'waterToday', 'proteinToday', 'sleepToday'],
  },
  {
    title: 'Métricas',
    keys: ['workouts', 'cardioTime', 'verified', 'unverified', 'sleepHours', 'water'],
  },
];

export function MonitoringPanel() {
  const selected = useMonitoring();
  const [error, fail] = useState(false);
  function apply(next: Monitoring) {
    try {
      saveMonitoring(next);
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <section className="monitoring-panel">
      <details>
        <summary>
          <SlidersHorizontal size={19} aria-hidden="true" />
          Monitoramento
        </summary>
        <p>
          Escolha o que aparece nos painéis. Ocultar um indicador mantém os
          registros e as metas do protocolo.
        </p>
        {groups.map(({ title, keys }) => (
          <fieldset className="calorie-pref" key={title}>
            <legend>{title}</legend>
            {keys.map((key) => (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={selected[key]}
                onClick={() => apply({ ...selected, [key]: !selected[key] })}
              >
                {indicators[key][0]}
                <span aria-hidden="true" />
              </button>
            ))}
          </fieldset>
        ))}
        {error && (
          <p role="alert">
            Não foi possível salvar a preferência neste aparelho.
          </p>
        )}
      </details>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Ruler } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
import {
  measurementKeys,
  measurementLabels,
  unitFor,
  type Measurement,
} from '@/core/types/measurements';
import { Choice } from '../Choice';
import { MetricCard } from '../tabs/MetricsTab';

const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const dateLabel = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeZone: 'UTC',
});
export function Progress() {
  const records = useBayGymStore((s) => s.recentCheckins);
  const [selected, select] = useState<Measurement>();
  const [offset, setOffset] = useState(0);
  const key =
    selected ??
    measurementKeys.find((k) => records.some((r) => r[k] != null)) ??
    'peso_jejum_kg';
  const points = useMemo(
    () =>
      records
        .flatMap((r) => {
          const value = r[key];
          return value == null ? [] : [{ date: r.date.slice(0, 10), value }];
        })
        .sort((a, b) => a.date.localeCompare(b.date)),
    [records, key],
  );
  const end = Math.max(0, points.length - offset);
  const slice = points.slice(Math.max(0, end - 28), end);
  const first = slice[0],
    last = slice.at(-1);
  const format = (value: number) => fmt.format(value) + ' ' + unitFor(key);
  const diff = last && first ? last.value - first.value : 0;
  return (
    <div className="measurement-progress">
      <h3 className="font-display">Evolução</h3>
      <Choice
        aria-label="Medida para comparar"
        value={key}
        onChange={(e) => {
          select(e.target.value as Measurement);
          setOffset(0);
        }}
      >
        {measurementKeys.map((k) => (
          <option key={k} value={k}>
            {measurementLabels[k]}
          </option>
        ))}
      </Choice>
      {last ? (
        <>
          <p aria-live="polite">
            {slice.length === 1
              ? 'Primeiro registro em ' + dateLabel.format(new Date(last.date))
              : dateLabel.format(new Date(first.date)) +
                ' a ' +
                dateLabel.format(new Date(last.date)) +
                ' · ' +
                (diff > 0 ? '+' : '') +
                format(diff)}
          </p>
          <MetricCard
            key={key + offset}
            title={
              'Último valor de ' +
              measurementLabels[key].toLowerCase() +
              ' no período'
            }
            icon={Ruler}
            value={last.value}
            format={format}
            points={slice}
            color="var(--brand)"
          />
          {points.length > 28 && (
            <div className="flex flex-wrap justify-between">
              <button
                className="body-link"
                disabled={end <= 28}
                onClick={() => setOffset(offset + 28)}
              >
                Anteriores
              </button>
              <button
                className="body-link"
                disabled={offset === 0}
                onClick={() => setOffset(offset - 28)}
              >
                Mais recentes
              </button>
            </div>
          )}
        </>
      ) : (
        <p>Registre essa medida para acompanhar a evolução.</p>
      )}
    </div>
  );
}

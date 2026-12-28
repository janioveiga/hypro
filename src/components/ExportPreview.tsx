import { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { HyproDatabaseSnapshot } from '@/core/storage/types';

export function dateRange(start: string, end: string) {
  const short = (day: string) =>
    day.slice(0, 10).split('-').reverse().join('/');
  return start === end ? short(start) : short(start) + ' a ' + short(end);
}

// Count actual log rows, not inferred days, child sets, plan documents or XP.
export function logSummary(data: HyproDatabaseSnapshot) {
  const tables = [
    data.workout_sessions,
    data.cardio_logs,
    data.meal_logs,
    data.hydration_logs,
    data.sleep_logs,
    data.daily_checkins,
  ];
  let first = '',
    last = '',
    count = 0;
  for (const rows of tables)
    for (const row of rows) {
      const day = row.date.slice(0, 10);
      if (!first || day < first) first = day;
      if (day > last) last = day;
      count++;
    }
  const details = [
    [data.workout_sessions.length, 'Treinos'],
    [data.set_logs.length, 'Séries'],
    [data.cardio_logs.length, 'Cardios'],
    [data.meal_logs.length, 'Refeições'],
    [data.hydration_logs.length, 'Água'],
    [data.sleep_logs.length, 'Sono'],
    [data.daily_checkins.length, 'Autoavaliações'],
    [data.plan_versions.length, 'Planos'],
  ]
    .map(([n, name]) => name + ' (' + n + ')')
    .join(' · ');
  return {
    details,
    history: count
      ? dateRange(first, last) +
        ' · ' +
        count +
        (count === 1 ? ' registro' : ' registros')
      : 'Sem registros diários',
  };
}

export type PreviewFile = {
  name: string;
  raw: string;
  title: string;
  summary: string;
  details: string;
  privacy: string;
};
export function ExportPreview({
  file,
  busy,
  cancel,
  confirm,
}: {
  file: PreviewFile;
  busy: boolean;
  cancel: () => void;
  confirm: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [file]);
  return (
    <section
      aria-label="Prévia da exportação"
      className="space-y-3 text-sm break-words"
    >
      <h3
        className="flex gap-2 items-center font-bold text-base"
        tabIndex={-1}
        ref={heading}
      >
        <ShieldCheck size={18} aria-hidden />
        {file.title}
      </h3>
      <p className="font-semibold">{file.summary}</p>
      <p>{file.privacy}</p>
      <details>
        <summary>Conferir conteúdo</summary>
        <p>{file.details}</p>
        <p>
          As séries são contadas à parte. Planos e séries não entram no total de
          registros diários.
        </p>
      </details>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          disabled={busy}
          type="button"
          className="bay-btn bay-btn-primary"
          onClick={confirm}
        >
          Confirmar exportação
        </button>
        <button
          disabled={busy}
          type="button"
          className="bay-btn bay-btn-soft"
          onClick={cancel}
        >
          Cancelar
        </button>
      </div>
    </section>
  );
}

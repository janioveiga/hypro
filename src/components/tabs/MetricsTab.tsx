import { useId, useMemo, useState } from 'react';
import {
  Activity,
  ChartNoAxesColumn,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  Moon,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { buildMetricsDashboard } from '@/core/engine/metricsDashboard';
import type { MetricsPeriod } from '@/core/engine/metricsDashboard';
import { useBayGymStore } from '@/state/useBayGymStore';

const numberFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const fullDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const minutesLabel = `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
  const secondsLabel = `${remainder} ${remainder === 1 ? 'segundo' : 'segundos'}`;
  if (minutes === 0 && remainder > 0) return secondsLabel;
  return remainder === 0 ? minutesLabel : `${minutesLabel} e ${secondsLabel}`;
}

const formatCount = (value: number) => numberFormat.format(value);
const formatSleep = (value: number) =>
  `${numberFormat.format(value)} ${value === 1 ? 'hora' : 'horas'}`;
const formatWater = (value: number) =>
  `${numberFormat.format(value / 1000)} ${value === 1000 ? 'litro' : 'litros'}`;

interface MetricCardProps {
  title: string;
  icon: LucideIcon;
  value: number | null;
  format: (value: number) => string;
  points: { date: string; value: number | null }[];
  caption?: string;
  isUnverified?: boolean;
}

function MetricCard({
  title,
  icon: Icon,
  value,
  format,
  points,
  caption,
  isUnverified,
}: MetricCardProps) {
  const headingId = useId();
  const isLongPeriod = points.length > 7;
  const maximum = Math.max(0, ...points.map((point) => point.value ?? 0));

  return (
    <section className="bay-card min-w-0 bg-white p-4" aria-labelledby={headingId}>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#FDECEF] text-[#A61E2B]">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <h3 id={headingId} className="font-display text-base font-bold leading-tight">
          {title}
        </h3>
      </div>
      <p className="mt-2.5 font-display text-2xl font-bold leading-tight tracking-tight">
        {value === null ? 'Sem registro' : format(value)}
      </p>
      {caption && <p className="mt-1 text-xs text-[#525866]">{caption}</p>}

      {maximum > 0 && (
        <>
          <div aria-hidden="true" className="mt-3">
            {maximum > 0 && (
              <p className="mb-1 text-right text-[11px] text-[#525866]">
                Pico diário {format(maximum)}
              </p>
            )}
            <div
              className={`grid h-[4.5rem] grid-rows-1 items-end rounded-xl bg-[#F5F6FA] p-1.5 ${isLongPeriod ? 'gap-0.5' : 'gap-1.5'}`}
              style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
            >
              {points.map((point) => {
                const amount = point.value;
                if (amount === null) {
                  return (
                    <span
                      key={point.date}
                      className="h-2 rounded-sm border border-dashed border-[#747985]"
                    />
                  );
                }
                const height = maximum > 0 ? (amount / maximum) * 100 : 0;
                return (
                  <span
                    key={point.date}
                    className={`rounded-t-sm ${isUnverified ? 'bg-[#111318]' : 'bg-[#E63946]'}`}
                    style={{ height: `max(2px, ${height}%)` }}
                  />
                );
              })}
            </div>
            <div
              className={`mt-1.5 grid gap-0.5 text-center text-[10px] text-[#525866] ${isLongPeriod ? 'grid-cols-4' : 'grid-cols-7'}`}
            >
              {points
                .filter((_, index) => !isLongPeriod || index % 7 === 0)
                .map(({ date }) => (
                  <span key={date}>{shortDate.format(new Date(date))}</span>
                ))}
            </div>
          </div>

          <details className="mt-1 text-xs text-[#525866]">
            <summary className="min-h-11 cursor-pointer rounded-md py-3.5 font-semibold">
              Valores por dia<span className="sr-only"> de {title.toLocaleLowerCase('pt-BR')}</span>
            </summary>
            <dl className="divide-y divide-[#E3E5EB]">
              {points.map((point) => (
                <div key={point.date} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
                  <dt>{fullDate.format(new Date(point.date))}</dt>
                  <dd className="font-semibold text-[#111318]">
                    {point.value === null ? 'Sem registro' : format(point.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
    </section>
  );
}

export function MetricsTab() {
  const todayIso = useBayGymStore((state) => state.todayIso);
  const workoutSessions = useBayGymStore((state) => state.workoutSessions);
  const exerciseExecutions = useBayGymStore((state) => state.exerciseExecutions);
  const setLogs = useBayGymStore((state) => state.setLogs);
  const cardioLogs = useBayGymStore((state) => state.allCardioLogs);
  const hydrationLogs = useBayGymStore((state) => state.allHydrationLogs);
  const sleepLogs = useBayGymStore((state) => state.recentSleepLogs);
  const [period, setPeriod] = useState<MetricsPeriod>(7);
  const metrics = useMemo(
    () =>
      buildMetricsDashboard({
        todayIso,
        period,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        cardioLogs,
        hydrationLogs,
        sleepLogs,
      }),
    [
      todayIso,
      period,
      workoutSessions,
      exerciseExecutions,
      setLogs,
      cardioLogs,
      hydrationLogs,
      sleepLogs,
    ]
  );
  const series = (key: Exclude<keyof (typeof metrics.days)[number], 'date'>) =>
    metrics.days.map((day) => ({ date: day.date, value: day[key] }));
  const recordedDaysLabel = (count: number) => `${count} de ${period} dias registrados`;
  const startDate = shortDate.format(new Date(metrics.days[0].date));
  const endDate = shortDate.format(new Date(todayIso));

  return (
    <div className="mx-auto w-full max-w-[740px] space-y-4 pb-6 text-[#111318]">
      <header className="bay-card bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#E63946] text-[#111318]">
              <ChartNoAxesColumn className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-bold leading-tight">Métricas</h2>
              <p className="text-xs text-[#525866]" aria-live="polite">
                {startDate} a {endDate}
              </p>
            </div>
          </div>
          <div
            role="group"
            aria-label="Período das métricas"
            className="flex gap-1 rounded-xl bg-[#F5F6FA] p-1"
          >
            {([7, 28] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={period === days}
                onClick={() => setPeriod(days)}
                className={`min-h-11 rounded-lg px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318] ${period === days ? 'bg-[#111318] text-white' : 'text-[#111318]'}`}
              >
                {days} dias
              </button>
            ))}
          </div>
        </div>
      </header>

      {metrics.days.some((d) => d.workouts || d.sleepHours || d.waterMl || d.cardioSeconds) && (
        <p className="flex items-center gap-2 px-1 text-xs text-[#525866]">
          <span
            aria-hidden="true"
            className="h-2 w-5 rounded-sm border border-dashed border-[#747985]"
          />
          O tracejado indica dias sem registro.
        </p>
      )}

      <div className="grid items-start gap-3 min-[570px]:grid-cols-2">
        <MetricCard
          title="Treinos concluídos"
          icon={Dumbbell}
          value={metrics.workouts}
          format={formatCount}
          points={series('workouts')}
        />
        <MetricCard
          title="Tempo real de cardio"
          icon={Activity}
          value={metrics.cardio.recordedDays > 0 ? metrics.cardio.total : null}
          format={formatDuration}
          points={series('cardioSeconds')}
        />
        <MetricCard
          title="Séries verificadas"
          icon={ClipboardCheck}
          value={metrics.verifiedSets}
          format={formatCount}
          points={series('verifiedSets')}
        />
        <MetricCard
          title="Séries não verificadas"
          icon={Zap}
          value={metrics.unverifiedSets}
          format={formatCount}
          points={series('unverifiedSets')}
          caption="Exercícios concluídos diretamente"
          isUnverified
        />
        <MetricCard
          title="Média de sono"
          icon={Moon}
          value={metrics.sleep.average}
          format={formatSleep}
          points={series('sleepHours')}
          caption={recordedDaysLabel(metrics.sleep.recordedDays)}
        />
        <MetricCard
          title="Média de hidratação"
          icon={Droplets}
          value={metrics.hydration.average}
          format={formatWater}
          points={series('waterMl')}
          caption={recordedDaysLabel(metrics.hydration.recordedDays)}
        />
      </div>
    </div>
  );
}

import { MonitoringPanel } from '../settings/MonitoringPanel';
import { useShowCalories } from '../CaloriePreference';
import { useMonitoring } from '../settings/useMonitoring';
import { indicators, type Indicator } from '@/core/storage/monitoring';
import {lazy,Suspense} from 'react';
import {Ruler} from 'lucide-react';
const Measurements=lazy(()=>import('../measurements/Measurements'));
import { EnergyHistory } from '@/components/Energy';
import { Expand } from '@/components/Expand';
import { useSequence } from '@/components/movement';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  Moon,
  Zap,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { buildMetricsDashboard } from '@/core/engine/metricsDashboard';
import type { MetricsPeriod } from '@/core/engine/metricsDashboard';
import { useBayGymStore } from '@/state/useBayGymStore';
import './MetricsTab.css';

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
  color: string;
}

export function MetricCard({ title, icon: Icon, value, format, points, caption, color }: MetricCardProps) {
  const headingId = useId();
  const plot = useRef<HTMLDivElement>(null);
  const maximum = Math.max(0, ...points.map((point) => point.value ?? 0));
  const hasChart = maximum > 0;
  const [selectedDate, setSelectedDate] = useState<string>();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const dateIndex = points.findIndex((point) => point.date === selectedDate);
  const activeIndex = dateIndex >= 0 ? dateIndex : points.length - 1;
  const selected = points[activeIndex];
  // Keep the active bar and its date visible together, even after rotation.
  useLayoutEffect(() => {
    const area = plot.current;
    const target = buttons.current[activeIndex];
    if (!area || !target) return;
    const reveal = () => {
      // Fit whole dates across the plot. At large font sizes the date text
      // sets the minimum, so a number never overlaps an adjacent day.
      const minimum = Math.max(48, parseFloat(getComputedStyle(area).fontSize) * 3);
      const width = area.clientWidth;
      if (!width) return;
      const visible = Math.max(1, Math.floor(width / minimum));
      const step = (width / visible) + 'px';
      if (area.style.getPropertyValue('--plot-step') !== step)
        area.style.setProperty('--plot-step', step);
      const frame = area.getBoundingClientRect();
      const bar = target.getBoundingClientRect();
      if (bar.right > frame.right) area.scrollLeft += bar.right - frame.right;
      else if (bar.left < frame.left) area.scrollLeft -= frame.left - bar.left;
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(area);
    return () => observer.disconnect();
  }, [activeIndex, hasChart, points.length]);
  const labelValue = (amount: number | null) => (amount === null ? 'Sem registro' : format(amount));
  const chartStyle = {
    '--metric-color': color,
    order: hasChart ? 0 : 1,
    '--metric-columns': points.length,
  } as CSSProperties;

  return (
    <section
      data-chart={hasChart}
      className="metrics-card"
      style={chartStyle}
      aria-labelledby={headingId}
    >
      <div className="metric-label">
        <span className="metrics-icon flex size-9 shrink-0 items-center justify-center rounded-xl">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <h3 id={headingId} className="font-display text-base font-bold leading-tight">
          {title}
        </h3>
      </div>
      <p className="metric-value font-display">
        {value === null ? 'Sem registro' : format(value)}
      </p>
      {!hasChart && caption && <p className="metric-caption">{caption}</p>}

      {hasChart && (
        <>
          <div ref={plot} className="metric-plot">
            <div
              className="metrics-chart" data-days={points.length}
              role="group"
              aria-label={`Gráfico diário de ${title.toLocaleLowerCase('pt-BR')}`}
            >
              {points.map((point, index) => (
                <button
                  ref={(button) => {
                    buttons.current[index] = button;
                  }}
                  key={point.date}
                  type="button"
                  aria-label={`${fullDate.format(new Date(point.date))} · ${labelValue(point.value)}`}
                  aria-pressed={index === dateIndex}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => setSelectedDate(index === dateIndex ? undefined : point.date)}
                  onKeyDown={(event) => {
                    const destinations: Record<string, number | undefined> = {
                      ArrowLeft: Math.max(0, index - 1),
                      ArrowRight: Math.min(points.length - 1, index + 1),
                      Home: 0,
                      End: points.length - 1,
                    };
                    const destination = destinations[event.key];
                    if (destination === undefined) return;
                    event.preventDefault();
                    setSelectedDate(points[destination].date);
                    buttons.current[destination]?.focus();
                  }}
                  className="metrics-day"
                  style={{ "--step": index % 7 } as CSSProperties}
                >
                  <span
                    aria-hidden="true"
                    className={
                      point.value === null ? 'metrics-bar metrics-bar-missing' : 'metrics-bar'
                    }
                    style={
                      point.value === null
                        ? undefined
                        : {
                            height: `max(2px, ${(point.value / maximum) * 100}%)`,
                          }
                    }
                  />
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="metric-dates"
            >
              {points.map(({ date }) => (
                  <span key={date}>{shortDate.format(new Date(date))}</span>
                ))}
            </div>
          </div>

          <Expand>{dateIndex >= 0 && (
            <div className="metrics-chart-toolbar">
              <p className="metrics-day-summary" aria-live="polite">
                {shortDate.format(new Date(selected.date))} · {labelValue(selected.value)}
              </p>
              <div className="flex shrink-0">
                <button
                  type="button"
                  className="metrics-date-step"
                  aria-label="Dia anterior"
                  disabled={activeIndex === 0}
                  onClick={() => setSelectedDate(points[activeIndex - 1].date)}
                >
                  <ChevronLeft aria-hidden="true" size={16} />
                </button>
                <button
                  type="button"
                  className="metrics-date-step"
                  aria-label="Dia seguinte"
                  disabled={activeIndex === points.length - 1}
                  onClick={() => setSelectedDate(points[activeIndex + 1].date)}
                >
                  <ChevronRight aria-hidden="true" size={16} />
                </button>
              </div>
            </div>
          )}</Expand>
          <details className="metric-values">
            <summary className="metric-details">
              Valores por dia<span className="sr-only"> de {title.toLocaleLowerCase('pt-BR')}</span>
            </summary>
            {caption && <p className="metric-caption">{caption}</p>}
            <dl tabIndex={0} className="divide-y divide-[#E3E5EB]">
              {points.map((point) => (
                <div
                  key={point.date}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2"
                >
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
  const visible = useMonitoring();
  const energy = useShowCalories();
  const todayIso = useBayGymStore((state) => state.todayIso);
  const workoutSessions = useBayGymStore((state) => state.workoutSessions);
  const exerciseExecutions = useBayGymStore((state) => state.exerciseExecutions);
  const setLogs = useBayGymStore((state) => state.setLogs);
  const cardioLogs = useBayGymStore((state) => state.allCardioLogs);
  const hydrationLogs = useBayGymStore((state) => state.allHydrationLogs);
  const sleepLogs = useBayGymStore((state) => state.recentSleepLogs);
  const [body,setBody]=useState(false);
  const [period, setPeriod] = useState<MetricsPeriod>(7);
  const cards = useRef<HTMLDivElement>(null);
  useSequence(cards, '.metrics-card', period);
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

  const entries: [Indicator, Omit<MetricCardProps, 'title'>][] = [
    ['workouts', {icon:Dumbbell, color:'#315df5', value:metrics.workouts,
      format:formatCount, points:series('workouts')}],
    ['cardioTime', {icon:Activity, color:'#087a64',
      value:metrics.cardio.recordedDays ? metrics.cardio.total : null,
      format:formatDuration, points:series('cardioSeconds')}],
    ['verified', {icon:ClipboardCheck, color:'#6746d5', value:metrics.verifiedSets,
      format:formatCount, points:series('verifiedSets')}],
    ['unverified', {icon:Zap, color:'#ad4c0a', value:metrics.unverifiedSets,
      format:formatCount, points:series('unverifiedSets'), caption:'Exercícios concluídos diretamente'}],
    ['sleepHours', {icon:Moon, color:'#7c3bab', value:metrics.sleep.average,
      format:formatSleep, points:series('sleepHours'), caption:recordedDaysLabel(metrics.sleep.recordedDays)}],
    ['water', {icon:Droplets, color:'#0876a8', value:metrics.hydration.average,
      format:formatWater, points:series('waterMl'), caption:recordedDaysLabel(metrics.hydration.recordedDays)}],
  ];
  const shown = entries.filter(([key]) => visible[key]);
  const plotted = shown.filter(([,card]) => card.points.some(p => (p.value ?? 0) > 0));
  const plain = shown.filter(entry => !plotted.includes(entry));
  if(body)return <Suspense fallback={<p role="status">Abrindo medidas…</p>}><Measurements back={()=>setBody(false)}/></Suspense>;
  return (
    <div className="metrics-dashboard">
      <header className="metrics-header">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#315df5] text-white">
              <ChartNoAxesColumn className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-bold leading-tight">Métricas</h2>
              <p className="text-xs text-[#525866]" aria-live="polite">
                {startDate} a {endDate}
              </p>
            </div>
          </div>
          <button type="button" className="bay-btn bay-btn-soft" onClick={()=>setBody(true)}><Ruler size={18}/>Medidas corporais</button>
          {(shown.length > 0 || energy) && <div
            role="group"
            aria-label="Período das métricas"
            className="metrics-range"
          >
            {([7, 28] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={period === days}
                onClick={() => setPeriod(days)}
                className="metrics-period min-h-11 rounded-lg px-3 text-xs font-bold"
              >
                {days} dias
              </button>
            ))}
          </div>}
        </div>
        <MonitoringPanel metricsOnly />
      </header>
      {!shown.length && !energy && <p role="status" className="bay-card p-4">Os indicadores estão ocultos. Escolha o que deseja acompanhar acima.</p>}

      {plotted.length > 0 && (
        <p className="metrics-legend">
          <span
            aria-hidden="true"
            className="h-2 w-5 rounded-sm border border-dashed border-[#747985]"
          />
          Dia sem registro
        </p>
      )}

      {shown.length > 0 && <div ref={cards} className="metrics-grid">
        {[plotted, plain].map((group,index) => group.length > 0 && (
          <div className="metric-group" key={index}>
            {group.map(([key,card]) => <MetricCard key={key} title={indicators[key][0]} {...card} />)}
          </div>
        ))}
      </div>}
      <EnergyHistory key={period} start={metrics.days[0].date} end={todayIso} />
    </div>
  );
}

import { MonitoringPanel } from '../settings/MonitoringPanel';
import { DailyReports } from '../DailyReports';
import { useShowCalories } from '../CaloriePreference';
import { useMonitoring } from '../settings/useMonitoring';
import { indicators, type Indicator } from '@/core/storage/monitoring';
import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  Moon,
  Ruler,
  Scale,
  Zap,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { buildMetricsDashboard } from '@/core/engine/metricsDashboard';
import type { MetricsPeriod } from '@/core/engine/metricsDashboard';
import {
  computeMuscleFatigue,
  computeWorkoutDetailsSummary,
} from '@/core/engine/muscleFatigue';
import { EnergyHistory } from '@/components/Energy';
import { Expand } from '@/components/Expand';
import { MuscleFatigueCard } from '@/components/metrics/MuscleFatigueCard';
import { WorkoutDetailsSection } from '@/components/metrics/WorkoutDetailsSection';
import { useSequence } from '@/components/movement';
import { useBayGymStore } from '@/state/useBayGymStore';
import './MetricsTab.css';

const Measurements = lazy(() => import('../measurements/Measurements'));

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
const dateWithYear = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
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
const formatKg = (value: number) => `${numberFormat.format(value)} kg`;
const formatCm = (value: number) => `${numberFormat.format(value)} cm`;

interface MetricCardProps {
  title: string;
  icon: LucideIcon;
  value: number | null;
  format: (value: number) => string;
  points: { date: string; value: number | null }[];
  caption?: string;
  color: string;
  periodLabel?: string;
  sourceLabel?: string;
}

function buildSparklinePoints(
  points: { date: string; value: number | null }[],
  recorded: { date: string; value: number }[],
) {
  const values = recorded.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = 120;
  const height = 28;
  const pad = 3;
  const totalSlots = Math.max(1, points.length - 1);
  return points
    .map((point, idx) => ({ point, idx }))
    .filter((entry): entry is { point: { date: string; value: number }; idx: number } =>
      entry.point.value !== null && entry.point.value > 0
    )
    .map(({ point, idx }) => {
      const x = points.length <= 1 ? width / 2 : pad + (idx / totalSlots) * (width - pad * 2);
      const y = max === min
        ? height / 2
        : height - pad - ((point.value - min) / (max - min)) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function MetricCard({
  title,
  icon: Icon,
  value,
  format,
  points,
  caption,
  color,
  periodLabel,
  sourceLabel,
}: MetricCardProps) {
  const headingId = useId();
  const plot = useRef<HTMLDivElement>(null);
  const maximum = Math.max(0, ...points.map((point) => point.value ?? 0));
  const hasChart = maximum > 0;
  const recordedPoints = points.filter((point): point is { date: string; value: number } => point.value !== null && point.value > 0);
  const hasSparkline = recordedPoints.length >= 2;
  const [selectedDate, setSelectedDate] = useState<string>();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const dateIndex = points.findIndex((point) => point.date === selectedDate);
  const activeIndex = dateIndex >= 0 ? dateIndex : points.length - 1;
  const selected = points[activeIndex];
  const sparkMin = hasSparkline ? Math.min(...recordedPoints.map((p) => p.value)) : 0;
  const sparkMax = hasSparkline ? Math.max(...recordedPoints.map((p) => p.value)) : 0;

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
    '--metric-columns': points.length,
  } as CSSProperties;
  const lowerTitle = title.toLocaleLowerCase('pt-BR');

  return (
    <section
      data-chart={hasChart}
      className="metrics-card"
      style={chartStyle}
      aria-labelledby={headingId}
    >
      <div className="metric-label">
        <span className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h4 id={headingId} className="font-display text-base font-bold leading-tight">
          {title}
        </h4>
      </div>
      <p className="metric-value font-display">
        {value === null ? 'Sem registro' : format(value)}
      </p>
      {!hasChart && caption && <p className="metric-caption">{caption}</p>}

      {hasSparkline ? (
        <div className="metric-sparkline-wrap">
          <svg
            className="metric-sparkline"
            viewBox="0 0 120 28"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              points={buildSparklinePoints(points, recordedPoints)}
            />
          </svg>
          <p className="metric-trend-text">
            Tendência no período: mínimo {format(sparkMin)} · máximo {format(sparkMax)} ({recordedPoints.length} dias com registro)
          </p>
        </div>
      ) : recordedPoints.length === 1 ? (
        <p className="metric-trend-hint">Registre ao menos 2 dias para ver a tendência.</p>
      ) : null}

      {hasChart && (
        <>
          <div ref={plot} className="metric-plot">
            <div
              className="metrics-chart" data-days={points.length}
              role="group"
              aria-label={`Gráfico diário de ${lowerTitle}`}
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
                  style={{ '--step': index % 7 } as CSSProperties}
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
            <div aria-hidden="true" className="metric-dates">
              {points.map(({ date }) => (
                <span key={date}>{shortDate.format(new Date(date))}</span>
              ))}
            </div>
          </div>

          <Expand>{dateIndex >= 0 && (
            <div className="metrics-chart-toolbar">
              <div className="min-w-0">
                <p className="metrics-day-summary" aria-live="polite">
                  {shortDate.format(new Date(selected.date))} · {labelValue(selected.value)}
                </p>
                {(periodLabel || sourceLabel) && (
                  <p className="metrics-day-meta">
                    {periodLabel && <>Período: {periodLabel}</>}
                    {periodLabel && sourceLabel && ' · '}
                    {sourceLabel && <>Origem: {sourceLabel}</>}
                  </p>
                )}
              </div>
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
              Valores por dia<span className="sr-only"> de {lowerTitle}</span>
            </summary>
            {caption && <p className="metric-caption">{caption}</p>}
            {(periodLabel || sourceLabel) && (
              <p className="metrics-day-meta mb-2">
                {periodLabel && <>Período: {periodLabel}</>}
                {periodLabel && sourceLabel && ' · '}
                {sourceLabel && <>Origem: {sourceLabel}</>}
              </p>
            )}
            <dl tabIndex={0} className="divide-y divide-[var(--line-soft)]">
              {points.map((point) => (
                <div
                  key={point.date}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2"
                >
                  <dt>{fullDate.format(new Date(point.date))}</dt>
                  <dd className="font-semibold text-[var(--ink)]">
                    {point.value === null ? 'Sem registro' : format(point.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}

      {!hasChart && (periodLabel || sourceLabel) && (
        <details className="metric-meta-details">
          <summary className="metric-details">
            Detalhes do indicador<span className="sr-only"> de {lowerTitle}</span>
          </summary>
          <p className="metrics-day-meta">
            {periodLabel && <>Período: {periodLabel}</>}
            {periodLabel && sourceLabel && ' · '}
            {sourceLabel && <>Origem: {sourceLabel}</>}
          </p>
        </details>
      )}
    </section>
  );
}

const SOURCE_LABELS: Partial<Record<Indicator, string>> = {
  workouts: 'Treinos concluídos',
  cardioTime: 'Registros de cardio',
  verified: 'Séries verificadas',
  unverified: 'Exercícios concluídos diretamente',
  sleepHours: 'Registros de sono',
  water: 'Registros de hidratação',
};

const PERFORMANCE_KEYS: Indicator[] = ['workouts', 'verified', 'unverified', 'cardioTime'];
const RECOVERY_KEYS: Indicator[] = ['sleepHours', 'water'];

export function MetricsTab() {
  const visible = useMonitoring();
  const energy = useShowCalories();
  const {
    todayIso,
    activePlan,
    userProfile,
    workoutSessions,
    exerciseExecutions,
    setLogs,
    cardioLogs,
    hydrationLogs,
    sleepLogs,
    recentCheckins,
  } = useBayGymStore(
    useShallow((state) => ({
      todayIso: state.todayIso,
      activePlan: state.activePlan,
      userProfile: state.userProfile,
      workoutSessions: state.workoutSessions,
      exerciseExecutions: state.exerciseExecutions,
      setLogs: state.setLogs,
      cardioLogs: state.allCardioLogs,
      hydrationLogs: state.allHydrationLogs,
      sleepLogs: state.recentSleepLogs,
      recentCheckins: state.recentCheckins,
    }))
  );
  const [body, setBody] = useState(false);
  const [period, setPeriod] = useState<MetricsPeriod>(7);
  const cards = useRef<HTMLDivElement>(null);
  const perfTitleId = useId();
  const workoutDetailsTitleId = useId();
  const recTitleId = useId();
  const foodTitleId = useId();
  const bodyTitleId = useId();
  const weightTitleId = useId();
  const waistTitleId = useId();
  const reportsTitleId = useId();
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

  const muscleFatigue = useMemo(
    () =>
      computeMuscleFatigue({
        todayIso,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        activePlan,
      }),
    [todayIso, workoutSessions, exerciseExecutions, setLogs, activePlan]
  );

  const workoutDetails = useMemo(
    () =>
      computeWorkoutDetailsSummary({
        todayIso,
        period,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        recentCheckins,
        initialWeight: userProfile?.peso_inicial_kg ?? null,
      }),
    [
      todayIso,
      period,
      workoutSessions,
      exerciseExecutions,
      setLogs,
      recentCheckins,
      userProfile?.peso_inicial_kg,
    ]
  );

  const latestWeight = useMemo(() => {
    const sorted = [...recentCheckins]
      .filter((c) => c.peso_jejum_kg != null)
      .sort((a, b) => b.date.slice(0, 10).localeCompare(a.date.slice(0, 10)));
    return sorted[0] ?? null;
  }, [recentCheckins]);

  const latestWaist = useMemo(() => {
    const sorted = [...recentCheckins]
      .filter((c) => c.cintura_cm != null)
      .sort((a, b) => b.date.slice(0, 10).localeCompare(a.date.slice(0, 10)));
    return sorted[0] ?? null;
  }, [recentCheckins]);

  const series = (key: Exclude<keyof (typeof metrics.days)[number], 'date'>) =>
    metrics.days.map((day) => ({ date: day.date, value: day[key] }));
  const recordedDaysLabel = (count: number) => `${count} de ${period} dias registrados`;
  const startDate = shortDate.format(new Date(metrics.days[0].date));
  const endDate = shortDate.format(new Date(todayIso));
  const periodLabel = `${startDate} a ${endDate} (${period} dias)`;

  const entries: [Indicator, Omit<MetricCardProps, 'title'>][] = [
    ['workouts', {
      icon: Dumbbell, color: '#315df5', value: metrics.workouts,
      format: formatCount, points: series('workouts'),
      periodLabel, sourceLabel: SOURCE_LABELS.workouts,
    }],
    ['cardioTime', {
      icon: Activity, color: '#087a64',
      value: metrics.cardio.recordedDays ? metrics.cardio.total : null,
      format: formatDuration, points: series('cardioSeconds'),
      periodLabel, sourceLabel: SOURCE_LABELS.cardioTime,
    }],
    ['verified', {
      icon: ClipboardCheck, color: '#6746d5', value: metrics.verifiedSets,
      format: formatCount, points: series('verifiedSets'),
      periodLabel, sourceLabel: SOURCE_LABELS.verified,
    }],
    ['unverified', {
      icon: Zap, color: '#ad4c0a', value: metrics.unverifiedSets,
      format: formatCount, points: series('unverifiedSets'),
      caption: 'Exercícios concluídos diretamente',
      periodLabel, sourceLabel: SOURCE_LABELS.unverified,
    }],
    ['sleepHours', {
      icon: Moon, color: '#7c3bab', value: metrics.sleep.average,
      format: formatSleep, points: series('sleepHours'),
      caption: recordedDaysLabel(metrics.sleep.recordedDays),
      periodLabel, sourceLabel: SOURCE_LABELS.sleepHours,
    }],
    ['water', {
      icon: Droplets, color: '#0876a8', value: metrics.hydration.average,
      format: formatWater, points: series('waterMl'),
      caption: recordedDaysLabel(metrics.hydration.recordedDays),
      periodLabel, sourceLabel: SOURCE_LABELS.water,
    }],
  ];

  const shown = entries.filter(([key]) => visible[key]);
  const perfShown = shown.filter(([key]) => PERFORMANCE_KEYS.includes(key));
  const recShown = shown.filter(([key]) => RECOVERY_KEYS.includes(key));
  const hasAnyPlot = shown.some(([, card]) => card.points.some((p) => (p.value ?? 0) > 0));

  if (body) {
    return (
      <Suspense fallback={<p role="status">Abrindo medidas…</p>}>
        <Measurements back={() => setBody(false)} initialTab="peso" />
      </Suspense>
    );
  }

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
              <p className="text-xs text-[var(--muted-ink)]" aria-live="polite">
                {startDate} a {endDate}
              </p>
            </div>
          </div>
          <button type="button" className="bay-btn bay-btn-soft" onClick={() => setBody(true)}>
            <Ruler size={18} aria-hidden="true" />
            Medidas corporais
          </button>
          {(shown.length > 0 || energy) && (
            <div
              role="group"
              aria-label="Período das métricas"
              className="metrics-range"
            >
              {([7, 14, 28] as const).map((days) => (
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
            </div>
          )}
        </div>
        <MonitoringPanel metricsOnly />
      </header>

      {!shown.length && !energy && (
        <p role="status" className="bay-card p-4">
          Os indicadores estão ocultos. Escolha o que deseja acompanhar acima.
        </p>
      )}

      {shown.length > 0 && !hasAnyPlot && (
        <div className="metrics-empty-guide bay-card" role="note">
          <strong>Sem registros neste período</strong>
          <p>
            Nenhum treino, sono, água ou cardio foi registrado em {startDate} a {endDate}. Contadores exibem 0 quando ainda não há sessões; medidas opcionais ficam como Sem registro até serem preenchidas.
          </p>
        </div>
      )}

      {hasAnyPlot && (
        <p className="metrics-legend">
          <span
            aria-hidden="true"
            className="h-2 w-5 rounded-sm border border-dashed border-[#747985]"
          />
          Dia sem registro
        </p>
      )}

      <div ref={cards} className="metrics-domains metrics-grid">
        {perfShown.length > 0 && (
          <section className="metrics-domain" aria-labelledby={perfTitleId}>
            <h3 id={perfTitleId} className="metrics-domain-title">Desempenho</h3>
            <div className="metric-group">
              {perfShown.map(([key, card]) => (
                <MetricCard key={key} title={indicators[key][0]} {...card} />
              ))}
            </div>
          </section>
        )}

        {perfShown.length > 0 && (
          <section className="metrics-domain" aria-labelledby={workoutDetailsTitleId}>
            <h3 id={workoutDetailsTitleId} className="metrics-domain-title">
              Detalhes do seu treino
            </h3>
            <MuscleFatigueCard summary={muscleFatigue} />
            <WorkoutDetailsSection summary={workoutDetails} showCalories={energy} />
          </section>
        )}

        {recShown.length > 0 && (
          <section className="metrics-domain" aria-labelledby={recTitleId}>
            <h3 id={recTitleId} className="metrics-domain-title">Recuperação</h3>
            <div className="metric-group">
              {recShown.map(([key, card]) => (
                <MetricCard key={key} title={indicators[key][0]} {...card} />
              ))}
            </div>
          </section>
        )}

        {energy && (
          <section className="metrics-domain" aria-labelledby={foodTitleId}>
            <h3 id={foodTitleId} className="metrics-domain-title">Alimentação</h3>
            <EnergyHistory key={period} start={metrics.days[0].date} end={todayIso} />
          </section>
        )}

        <section className="metrics-domain" aria-labelledby={bodyTitleId}>
          <h3 id={bodyTitleId} className="metrics-domain-title">Composição corporal</h3>
          <div className="metrics-body-grid">
            <section className="metrics-card" aria-labelledby={weightTitleId}>
              <div className="metric-label">
                <span className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl">
                  <Scale className="size-4" aria-hidden="true" />
                </span>
                <h4 id={weightTitleId} className="font-display text-base font-bold leading-tight">Peso em jejum</h4>
              </div>
              <p className="metric-value font-display">
                {latestWeight?.peso_jejum_kg != null ? formatKg(latestWeight.peso_jejum_kg) : 'Sem registro'}
              </p>
              <details className="metric-meta-details">
                <summary className="metric-details">
                  Detalhes do indicador<span className="sr-only"> de peso em jejum</span>
                </summary>
                <p className="metrics-day-meta">
                  Período: {latestWeight ? `último em ${dateWithYear.format(new Date(latestWeight.date.slice(0, 10)))}` : 'opcional (sem registro)'} · Origem: Autoavaliação e Medidas corporais
                </p>
              </details>
            </section>
            <section className="metrics-card" aria-labelledby={waistTitleId}>
              <div className="metric-label">
                <span className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl">
                  <Ruler className="size-4" aria-hidden="true" />
                </span>
                <h4 id={waistTitleId} className="font-display text-base font-bold leading-tight">Cintura</h4>
              </div>
              <p className="metric-value font-display">
                {latestWaist?.cintura_cm != null ? formatCm(latestWaist.cintura_cm) : 'Sem registro'}
              </p>
              <details className="metric-meta-details">
                <summary className="metric-details">
                  Detalhes do indicador<span className="sr-only"> de cintura</span>
                </summary>
                <p className="metrics-day-meta">
                  Período: {latestWaist ? `último em ${dateWithYear.format(new Date(latestWaist.date.slice(0, 10)))}` : 'opcional (sem registro)'} · Origem: Autoavaliação e Medidas corporais
                </p>
              </details>
            </section>
          </div>
        </section>

        <section className="metrics-domain" aria-labelledby={reportsTitleId}>
          <h3 id={reportsTitleId} className="metrics-domain-title">Relatórios</h3>
          <DailyReports />
        </section>
      </div>
    </div>
  );
}

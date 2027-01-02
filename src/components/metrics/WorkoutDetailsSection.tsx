import React, { useId } from 'react';
import { Clock, Dumbbell, Flame, Info, Layers } from 'lucide-react';
import { ClinicalAnatomySilhouettes } from '@/components/viewer3d/AnatomicalMuscleMap';
import type { MuscleGroup } from '@/core/types/catalog';
import {
  formatDurationHms,
  type WorkoutDetailsSummary,
} from '@/core/engine/muscleFatigue';

interface WorkoutDetailsSectionProps {
  summary: WorkoutDetailsSummary;
  showCalories: boolean;
}

const intFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function buildAreaPaths(values: number[], width = 140, height = 38, pad = 3) {
  const max = Math.max(...values, 0);
  if (max <= 0 || values.length === 0) return null;
  const totalSlots = Math.max(1, values.length - 1);
  const coords = values.map((v, idx) => {
    const x =
      values.length <= 1
        ? width / 2
        : pad + (idx / totalSlots) * (width - pad * 2);
    const y = height - pad - (v / max) * (height - pad * 2);
    return { x, y };
  });

  const line = coords
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const area = `${line} L${last.x.toFixed(1)} ${(height - pad).toFixed(1)} L${first.x.toFixed(1)} ${(height - pad).toFixed(1)} Z`;
  return { line, area };
}

const AreaSparkline: React.FC<{ values: number[]; color: string; gradientId: string }> = ({
  values,
  color,
  gradientId,
}) => {
  const paths = buildAreaPaths(values);
  if (!paths) {
    return (
      <div
        className="h-9 w-full rounded-xl border border-dashed border-[var(--line-soft)] flex items-center justify-center text-[11px] text-[var(--muted-ink)]"
        aria-hidden="true"
      >
        Sem sessões no período
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 140 38"
      preserveAspectRatio="none"
      className="h-9 w-full overflow-visible"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={paths.area} fill={`url(#${gradientId})`} />
      <path
        d={paths.line}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

function regionFillForIntensity(intensity: number): string {
  if (intensity <= 0) return '#CBD5E1';
  if (intensity <= 0.35) return '#93C5FD';
  if (intensity <= 0.7) return '#3B82F6';
  return '#E63946';
}

export const WorkoutDetailsSection: React.FC<WorkoutDetailsSectionProps> = ({
  summary,
  showCalories,
}) => {
  const uid = useId();
  const regionsTitleId = `${uid}-regions`;
  const [infoOpen, setInfoOpen] = React.useState(false);
  const durationSeries = summary.days.map((d) => d.durationSec);
  const calorieSeries = summary.days.map((d) => d.caloriesKcal);
  const exerciseSeries = summary.days.map((d) => d.exercisesCount);

  const fillForRegion = (group: MuscleGroup): string =>
    regionFillForIntensity(summary.intensityByGroup[group] ?? 0);

  const activeRegions = summary.muscleRegions.filter((r) => r.effectiveSets > 0);

  return (
    <div className="workout-details-section space-y-3">
      {/* Stacked area-sparkline KPI cards matching GymBay aesthetic */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Tempo de treino */}
        <article className="metrics-card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl"
                style={{ '--metric-color': 'var(--brand)' } as React.CSSProperties}
              >
                <Clock className="size-4" aria-hidden="true" />
              </span>
              <h4 className="font-display text-sm font-bold leading-tight truncate">
                Tempo de treino
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-[var(--muted-ink)] shrink-0">
              {summary.period}d
            </span>
          </div>
          <p className="font-display text-2xl font-extrabold tracking-tight tabular-nums text-[var(--ink)]">
            {formatDurationHms(summary.totals.durationSec)}
          </p>
          <AreaSparkline
            values={durationSeries}
            color="var(--brand)"
            gradientId={`${uid}-dur`}
          />
        </article>

        {/* Calorias (honors showCalories preference) */}
        {showCalories && (
          <article className="metrics-card space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ '--metric-color': '#E63946' } as React.CSSProperties}
                >
                  <Flame className="size-4" aria-hidden="true" />
                </span>
                <h4 className="font-display text-sm font-bold leading-tight truncate">
                  Calorias de treino
                </h4>
              </div>
              <span className="text-[11px] font-semibold text-[var(--muted-ink)] shrink-0">
                {summary.period}d
              </span>
            </div>
            <p className="font-display text-2xl font-extrabold tracking-tight tabular-nums text-[var(--ink)]">
              {summary.totals.caloriesKcal !== null
                ? `${intFormat.format(summary.totals.caloriesKcal)} kcal`
                : 'Sem peso'}
            </p>
            <AreaSparkline
              values={calorieSeries}
              color="#E63946"
              gradientId={`${uid}-kcal`}
            />
          </article>
        )}

        {/* Exercícios */}
        <article className="metrics-card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl"
                style={{ '--metric-color': '#087a64' } as React.CSSProperties}
              >
                <Dumbbell className="size-4" aria-hidden="true" />
              </span>
              <h4 className="font-display text-sm font-bold leading-tight truncate">
                Exercícios concluídos
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-[var(--muted-ink)] shrink-0">
              {summary.totals.workoutsCount}{' '}
              {summary.totals.workoutsCount === 1 ? 'treino' : 'treinos'}
            </span>
          </div>
          <p className="font-display text-2xl font-extrabold tracking-tight tabular-nums text-[var(--ink)]">
            {intFormat.format(summary.totals.exercisesCount)}
          </p>
          <AreaSparkline
            values={exerciseSeries}
            color="#087a64"
            gradientId={`${uid}-ex`}
          />
        </article>

        {/* 3-column volume summary: Séries · Repetições · Carga (kg) */}
        <article className="metrics-card flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl"
              style={{ '--metric-color': '#6746d5' } as React.CSSProperties}
            >
              <Layers className="size-4" aria-hidden="true" />
            </span>
            <h4 className="font-display text-sm font-bold leading-tight">
              Volume verificado
            </h4>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
              <dt className="text-[11px] font-medium text-[var(--muted-ink)]">Séries</dt>
              <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
                {intFormat.format(summary.totals.setsCount)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
              <dt className="text-[11px] font-medium text-[var(--muted-ink)]">Repetições</dt>
              <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
                {intFormat.format(summary.totals.repsCount)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
              <dt className="text-[11px] font-medium text-[var(--muted-ink)]">Carga</dt>
              <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
                {intFormat.format(Math.round(summary.totals.volumeLoadKg))}
                <span className="text-[11px] font-semibold text-[var(--muted-ink)] ml-0.5">kg</span>
              </dd>
            </div>
          </dl>
        </article>
      </div>

      {/* Regiões mais treinadas — strictly clinical dual-view silhouettes */}
      <section className="metrics-card space-y-3" aria-labelledby={regionsTitleId}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 id={regionsTitleId} className="font-display text-base font-bold leading-tight">
              Regiões mais treinadas
            </h4>
            <p className="text-xs text-[var(--muted-ink)]">
              Distribuição muscular nos últimos {summary.period} dias
            </p>
          </div>
          <button
            type="button"
            aria-expanded={infoOpen}
            aria-label="Como calculamos as regiões mais treinadas"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[var(--muted-ink)] hover:bg-black/5 dark:hover:bg-white/10"
            onClick={() => setInfoOpen((v) => !v)}
          >
            <Info className="size-4" aria-hidden="true" />
          </button>
        </div>

        {infoOpen && (
          <p
            role="note"
            className="p-2.5 rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] text-xs text-[var(--muted-ink)]"
          >
            Séries concluídas contam <strong>1,0×</strong> para o músculo primário e{' '}
            <strong>0,5×</strong> para cada sinergista do exercício executado.
          </p>
        )}

        <div
          className="clinical-studio p-2.5 rounded-2xl"
          aria-label="Mapa clínico das regiões mais treinadas"
        >
          <ClinicalAnatomySilhouettes fillFor={fillForRegion} compact />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted-ink)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-[#CBD5E1]" aria-hidden="true" />
              Sem treino
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-[#93C5FD]" aria-hidden="true" />
              Leve
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-[#3B82F6]" aria-hidden="true" />
              Moderado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-[#E63946]" aria-hidden="true" />
              Foco alto
            </span>
          </div>
        </div>

        {activeRegions.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {activeRegions.slice(0, 6).map((region) => (
              <span
                key={region.group}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] text-[var(--ink)]"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: regionFillForIntensity(region.intensity) }}
                  aria-hidden="true"
                />
                {region.label} · {decimalFormat.format(region.effectiveSets)} séries
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--muted-ink)]">
            Nenhuma região estimulada neste período. Conclua um treino para visualizar o mapa de distribuição.
          </p>
        )}
      </section>
    </div>
  );
};

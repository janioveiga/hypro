import React, { useId, useMemo, useState } from 'react';
import { Plus, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import type { AdaptiveWeightTrend } from '@/core/engine/adaptiveCalibration';

interface BodyWeightChartProps {
  trend: AdaptiveWeightTrend;
  goalKg: number | null;
  onRegisterWeight: () => void;
}

type WeightWindow = 30 | 90 | 'all';

const kgFmt = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const dateShort = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});

export const BodyWeightChart: React.FC<BodyWeightChartProps> = ({
  trend,
  goalKg,
  onRegisterWeight,
}) => {
  const uid = useId();
  const [windowRange, setWindowRange] = useState<WeightWindow>(30);

  const visiblePoints = useMemo(() => {
    if (windowRange === 'all' || trend.points.length === 0) return trend.points;
    const latestMs = Date.parse(`${trend.points[trend.points.length - 1].date}T00:00:00Z`);
    const cutoff = latestMs - (windowRange - 1) * 86_400_000;
    const sliced = trend.points.filter(
      (p) => Date.parse(`${p.date}T00:00:00Z`) >= cutoff
    );
    return sliced.length > 0 ? sliced : trend.points;
  }, [trend.points, windowRange]);

  const currentKg = trend.latestRawKg;
  const diffToGoal =
    currentKg !== null && goalKg !== null ? Number((currentKg - goalKg).toFixed(1)) : null;

  // Build smooth SVG chart coordinates
  const chart = useMemo(() => {
    if (visiblePoints.length === 0) return null;
    const W = 320;
    const H = 148;
    const padX = 14;
    const padY = 16;

    const values = visiblePoints.flatMap((p) => [p.rawKg, p.ewmaKg]);
    if (goalKg !== null) values.push(goalKg);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(0.8, maxVal - minVal);
    const yMin = minVal - span * 0.12;
    const yMax = maxVal + span * 0.12;

    const mapX = (idx: number) =>
      visiblePoints.length <= 1
        ? W / 2
        : padX + (idx / (visiblePoints.length - 1)) * (W - padX * 2);
    const mapY = (val: number) =>
      H - padY - ((val - yMin) / Math.max(0.1, yMax - yMin)) * (H - padY * 2);

    const ewmaCoords = visiblePoints.map((p, idx) => ({
      x: mapX(idx),
      y: mapY(p.ewmaKg),
      rawY: mapY(p.rawKg),
      point: p,
    }));

    const ewmaLine = ewmaCoords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${ewmaLine} L${ewmaCoords[ewmaCoords.length - 1].x.toFixed(1)} ${(H - padY).toFixed(1)} L${ewmaCoords[0].x.toFixed(1)} ${(H - padY).toFixed(1)} Z`;

    const goalY = goalKg !== null ? mapY(goalKg) : null;

    return { W, H, padX, padY, ewmaCoords, ewmaLine, areaPath, goalY, yMin, yMax };
  }, [visiblePoints, goalKg]);

  return (
    <div className="space-y-3">
      {/* Atual · Meta · Diferença 3-column summary (Reference Screenshot 1) */}
      <section className="bay-card p-4" aria-label="Resumo de peso corporal">
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
            <dt className="text-[11px] font-semibold text-[var(--muted-ink)]">Atual</dt>
            <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
              {currentKg !== null ? `${kgFmt.format(currentKg)} kg` : '—'}
            </dd>
          </div>
          <div className="rounded-2xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
            <dt className="text-[11px] font-semibold text-[var(--muted-ink)]">Meta</dt>
            <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
              {goalKg !== null ? `${kgFmt.format(goalKg)} kg` : 'Opcional'}
            </dd>
          </div>
          <div className="rounded-2xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2.5">
            <dt className="text-[11px] font-semibold text-[var(--muted-ink)]">Diferença</dt>
            <dd className="font-display text-lg font-extrabold tabular-nums text-[var(--brand)] mt-0.5">
              {diffToGoal !== null
                ? `${diffToGoal > 0 ? '+' : ''}${kgFmt.format(diffToGoal)} kg`
                : '—'}
            </dd>
          </div>
        </dl>

        {trend.weeklySlopeKg !== null && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-ink)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
              {trend.weeklySlopeKg >= 0 ? (
                <TrendingUp className="size-4 text-[var(--brand)]" aria-hidden="true" />
              ) : (
                <TrendingDown className="size-4 text-emerald-600" aria-hidden="true" />
              )}
              Tendência robusta:{' '}
              <span className="tabular-nums">
                {trend.weeklySlopeKg >= 0 ? '+' : ''}
                {trend.weeklySlopeKg.toFixed(2)} kg/sem
              </span>
            </span>
            {trend.latestEwmaKg !== null && (
              <span className="tabular-nums">
                EWMA atual: <strong>{kgFmt.format(trend.latestEwmaKg)} kg</strong>
              </span>
            )}
          </div>
        )}
      </section>

      {/* Weight vs Goal + EWMA Chart Card */}
      <section className="bay-card p-4 space-y-3" aria-label="Gráfico de peso e tendência EWMA">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-[var(--brand)]/10 text-[var(--brand)]">
              <Scale className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                Peso × Meta (EWMA)
              </h3>
              <p className="text-[11px] text-[var(--muted-ink)]">
                Peso em jejum é opcional — filtro anti-outlier ativo
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Janela do gráfico de peso"
            className="flex items-center gap-1 rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.12))] p-1"
          >
            {([
              [30, '30d'],
              [90, '90d'],
              ['all', 'Tudo'],
            ] as const).map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                aria-pressed={windowRange === val}
                onClick={() => setWindowRange(val)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  windowRange === val
                    ? 'bg-[var(--brand)] text-white'
                    : 'text-[var(--muted-ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {chart ? (
          <>
            <div className="rounded-2xl bg-[var(--surface-soft,rgba(148,163,184,0.08))] border border-[var(--line-soft)] p-2">
              <svg
                viewBox={`0 0 ${chart.W} ${chart.H}`}
                className="w-full h-40 overflow-visible"
                role="img"
                aria-label={`Evolução do peso com ${visiblePoints.length} registros`}
              >
                <defs>
                  <linearGradient id={`${uid}-grad`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#315df5" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#315df5" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Goal horizontal dashed reference */}
                {chart.goalY !== null && goalKg !== null && (
                  <g>
                    <line
                      x1={chart.padX}
                      x2={chart.W - chart.padX}
                      y1={chart.goalY}
                      y2={chart.goalY}
                      stroke="#E63946"
                      strokeWidth="1.4"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={chart.W - chart.padX}
                      y={Math.max(10, chart.goalY - 4)}
                      textAnchor="end"
                      fill="#E63946"
                      fontSize="9"
                      fontWeight="700"
                    >
                      Meta {kgFmt.format(goalKg)} kg
                    </text>
                  </g>
                )}

                {/* EWMA area + line */}
                {visiblePoints.length >= 2 && (
                  <>
                    <path d={chart.areaPath} fill={`url(#${uid}-grad)`} />
                    <path
                      d={chart.ewmaLine}
                      fill="none"
                      stroke="#315df5"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {/* Raw data points */}
                {chart.ewmaCoords.map((c) => (
                  <circle
                    key={c.point.date}
                    cx={c.x}
                    cy={c.rawY}
                    r={c.point.isOutlier ? 3 : 3.5}
                    fill={c.point.isOutlier ? '#94A3B8' : '#315df5'}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                    opacity={c.point.isOutlier ? 0.55 : 0.95}
                  />
                ))}
              </svg>

              <div className="flex items-center justify-between text-[11px] text-[var(--muted-ink)] px-2 pt-1 tabular-nums">
                <span>{dateShort.format(new Date(visiblePoints[0].date))}</span>
                <span>
                  {dateShort.format(
                    new Date(visiblePoints[visiblePoints.length - 1].date)
                  )}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted-ink)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-full bg-[#315df5]" aria-hidden="true" />
                  Tendência EWMA
                </span>
                {goalKg !== null && (
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 border-t-2 border-dashed border-[#E63946]" aria-hidden="true" />
                    Meta
                  </span>
                )}
              </div>
              <button
                type="button"
                className="inline-flex items-center gap-1 font-bold text-[var(--brand)]"
                onClick={onRegisterWeight}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Registrar peso
              </button>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--line-soft)] p-5 text-center space-y-2.5">
            <p className="text-sm font-semibold text-[var(--ink)]">
              Nenhuma pesagem registrada ainda
            </p>
            <p className="text-xs text-[var(--muted-ink)]">
              O acompanhamento de peso em jejum é 100% opcional. Quando quiser, registre na aba Medidas para ativar a curva EWMA e o TDEE adaptativo.
            </p>
            <button
              type="button"
              className="bay-btn bay-btn-primary mx-auto"
              onClick={onRegisterWeight}
            >
              <Plus className="size-4" aria-hidden="true" />
              Registrar peso
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

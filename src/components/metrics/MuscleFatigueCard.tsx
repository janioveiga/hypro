import React, { useId, useRef, useState } from 'react';
import { Activity, ChevronRight, X } from 'lucide-react';
import { ClinicalAnatomySilhouettes } from '@/components/viewer3d/AnatomicalMuscleMap';
import { useModalDialog } from '@/components/useModalDialog';
import type { MuscleGroup } from '@/core/types/catalog';
import type {
  MuscleFatigueEntry,
  MuscleFatigueStatus,
  MuscleFatigueSummary,
} from '@/core/engine/muscleFatigue';

interface MuscleFatigueCardProps {
  summary: MuscleFatigueSummary;
}

const STATUS_META: Record<
  MuscleFatigueStatus,
  { label: string; color: string; pillBg: string; pillText: string }
> = {
  enfraquecido: {
    label: 'Enfraquecido',
    color: '#CBD5E1',
    pillBg: 'bg-slate-100 dark:bg-slate-800',
    pillText: 'text-slate-600 dark:text-slate-300',
  },
  recuperado: {
    label: 'Recuperado',
    color: '#22C55E',
    pillBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    pillText: 'text-emerald-700 dark:text-emerald-300',
  },
  em_recuperacao: {
    label: 'Em recuperação',
    color: '#F59E0B',
    pillBg: 'bg-amber-50 dark:bg-amber-950/50',
    pillText: 'text-amber-700 dark:text-amber-300',
  },
  fadigado: {
    label: 'Fadigado',
    color: '#E63946',
    pillBg: 'bg-rose-50 dark:bg-rose-950/50',
    pillText: 'text-rose-700 dark:text-rose-300',
  },
};

const LEGEND_ORDER: MuscleFatigueStatus[] = [
  'enfraquecido',
  'recuperado',
  'em_recuperacao',
  'fadigado',
];

const formatDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function formatHoursSince(hours: number | null): string {
  if (hours === null) return 'Sem estímulo nos últimos 7 dias';
  if (hours < 1) return 'Treinado há menos de 1h';
  if (hours < 24) return `Último estímulo há ${hours}h`;
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return rem === 0
    ? `Último estímulo há ${days}d`
    : `Último estímulo há ${days}d ${rem}h`;
}

function statusSortRank(status: MuscleFatigueStatus): number {
  if (status === 'fadigado') return 0;
  if (status === 'em_recuperacao') return 1;
  if (status === 'recuperado') return 2;
  return 3;
}

export const MuscleFatigueCard: React.FC<MuscleFatigueCardProps> = ({ summary }) => {
  const headingId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useModalDialog(dialogRef, detailsOpen, { animated: true });

  const fillFor = (group: MuscleGroup): string => {
    const entry = summary.byGroup[group];
    return STATUS_META[entry?.status ?? 'enfraquecido'].color;
  };

  const sortedEntries: MuscleFatigueEntry[] = [...summary.entries].sort(
    (a, b) =>
      statusSortRank(a.status) - statusSortRank(b.status) ||
      b.fatiguePct - a.fatiguePct ||
      b.weeklyEffectiveSets - a.weeklyEffectiveSets
  );

  return (
    <section
      className="metrics-card muscle-fatigue-card"
      aria-labelledby={headingId}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="metrics-icon flex size-8 shrink-0 items-center justify-center rounded-xl"
            style={{ '--metric-color': '#E63946' } as React.CSSProperties}
          >
            <Activity className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 id={headingId} className="font-display text-base font-bold leading-tight">
              Fadiga muscular
            </h4>
            <p className="text-xs text-[var(--muted-ink)]">
              Estado de recuperação dos últimos 7 dias
            </p>
          </div>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 min-h-10 px-2.5 rounded-xl text-xs font-bold text-[var(--brand)] hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
          onClick={() => setDetailsOpen(true)}
        >
          Ver detalhes
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Strictly clinical dual-view silhouettes (Visual Duality) */}
      <div
        className="clinical-studio p-2.5 rounded-2xl"
        aria-label="Mapa clínico de fadiga muscular"
      >
        <ClinicalAnatomySilhouettes fillFor={fillFor} compact />
      </div>

      {/* 4-state clinical legend */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3"
        aria-label="Legenda de fadiga muscular"
      >
        {LEGEND_ORDER.map((status) => {
          const meta = STATUS_META[status];
          const count = summary.counts[status];
          return (
            <div
              key={status}
              className="flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)]"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="size-2.5 rounded-full shrink-0 border border-black/10"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold truncate text-[var(--ink)]">
                  {meta.label}
                </span>
              </span>
              <span className="text-[11px] font-bold tabular-nums text-[var(--muted-ink)]">
                {count}
              </span>
            </div>
          );
        })}
      </div>

      {!summary.hasRecentData && (
        <p className="mt-2.5 text-xs text-[var(--muted-ink)]">
          Conclua treinos nos últimos 7 dias para acompanhar a recuperação estimada por grupo muscular.
        </p>
      )}

      {/* Native <dialog> breakdown */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        className="bay-dialog max-w-lg w-[calc(100%-24px)] rounded-3xl p-0 bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-soft)] shadow-2xl"
        onClose={() => setDetailsOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setDetailsOpen(false);
        }}
      >
        <div className="p-4 sm:p-5 max-h-[82vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line-soft)]">
            <div>
              <h3 id={dialogTitleId} className="font-display text-lg font-bold">
                Detalhes da fadiga muscular
              </h3>
              <p className="text-xs text-[var(--muted-ink)]">
                Estimativa local baseada em séries efetivas (1,0× primário · 0,5× sinergista), RIR e tempo de recuperação.
              </p>
            </div>
            <button
              type="button"
              aria-label="Fechar detalhes de fadiga muscular"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
              onClick={() => setDetailsOpen(false)}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <ul className="divide-y divide-[var(--line-soft)] mt-2">
            {sortedEntries.map((entry) => {
              const meta = STATUS_META[entry.status];
              const volRatio = Math.min(100, Math.round((entry.weeklyEffectiveSets / Math.max(1, entry.mrv)) * 100));
              return (
                <li key={entry.group} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--ink)]">
                      {entry.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.pillBg} ${meta.pillText}`}
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--muted-ink)]">
                    <span>{formatHoursSince(entry.hoursSinceLastStimulus)}</span>
                    <span className="tabular-nums font-medium">
                      {entry.status === 'enfraquecido'
                        ? '0 séries na semana'
                        : `Recuperação ${entry.recoveryPct}% · ${formatDecimal.format(entry.weeklyEffectiveSets)} séries/sem`}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div
                      className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${volRatio}%`,
                          backgroundColor: meta.color,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--muted-ink)] tabular-nums">
                      Referência semanal: MEV {entry.mev} · MAV {entry.mav} · MRV {entry.mrv} séries (janela ~{entry.recoveryWindowHours}h)
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </dialog>
    </section>
  );
};

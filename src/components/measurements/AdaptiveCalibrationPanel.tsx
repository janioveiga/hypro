import React, { useState } from 'react';
import { Flame, Gauge, ShieldAlert, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import type { AdaptiveCalibrationReport } from '@/core/engine/adaptiveCalibration';

interface AdaptiveCalibrationPanelProps {
  report: AdaptiveCalibrationReport;
  hasActivePlan: boolean;
  onApplyReactiveDeload: (days?: number) => Promise<void>;
}

const intFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

const CONFIDENCE_LABELS = {
  alta: 'Confiança alta',
  media: 'Confiança média',
  baixa: 'Confiança baixa',
  insuficiente: 'Dados insuficientes',
} as const;

export const AdaptiveCalibrationPanel: React.FC<AdaptiveCalibrationPanelProps> = ({
  report,
  hasActivePlan,
  onApplyReactiveDeload,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState(false);
  const [error, setError] = useState('');

  const { readiness, tdee, rir } = report;

  const readinessColor =
    readiness.level === 'alta'
      ? '#22C55E'
      : readiness.level === 'moderada'
        ? '#F59E0B'
        : '#E63946';

  const readinessLabel =
    readiness.level === 'alta'
      ? 'Alta'
      : readiness.level === 'moderada'
        ? 'Moderada'
        : 'Baixa · fadiga acumulada';

  async function handleConfirmDeload() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onApplyReactiveDeload(7);
      setConfirmOpen(false);
      setAppliedNotice(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível aplicar o deload reativo.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" aria-label="Calibração adaptativa local">
      {/* 1. Readiness & Reactive Deload Card */}
      <section className="bay-card p-4 space-y-3" aria-label="Prontidão e deload reativo">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex size-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${readinessColor}1A`,
                color: readinessColor,
              }}
            >
              <Gauge className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                Prontidão local (7 dias)
              </h3>
              <p className="text-[11px] text-[var(--muted-ink)]">{readinessLabel}</p>
            </div>
          </div>
          <span
            className="font-display text-2xl font-extrabold tabular-nums"
            style={{ color: readinessColor }}
          >
            {readiness.score}
            <span className="text-xs font-semibold text-[var(--muted-ink)]">/100</span>
          </span>
        </div>

        <div
          className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${readiness.score}%`, backgroundColor: readinessColor }}
          />
        </div>

        <ul className="space-y-1 text-xs text-[var(--muted-ink)]">
          {readiness.signals.map((sig) => (
            <li key={sig} className="flex items-start gap-1.5">
              <span aria-hidden="true">•</span>
              <span>{sig}</span>
            </li>
          ))}
        </ul>

        {readiness.deloadAlreadyActive || appliedNotice ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            Deload reativo ativo no plano (volume reduzido para 60%, RIR 3–4, sem alterar calorias).
          </div>
        ) : hasActivePlan ? (
          <div className="pt-1 space-y-2">
            {!confirmOpen ? (
              <button
                type="button"
                className={
                  readiness.recommendReactiveDeload
                    ? 'bay-btn bay-btn-primary w-full justify-center'
                    : 'bay-btn bay-btn-soft w-full justify-center'
                }
                onClick={() => setConfirmOpen(true)}
              >
                <ShieldAlert className="size-4" aria-hidden="true" />
                {readiness.recommendReactiveDeload
                  ? 'Aplicar deload reativo recomendado (7 dias)'
                  : 'Aplicar deload reativo opcional (7 dias)'}
              </button>
            ) : (
              <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--surface-soft,rgba(148,163,184,0.1))] p-3 space-y-2.5">
                <p className="text-xs text-[var(--ink)]">
                  Ativar <strong>deload por 7 dias</strong> (séries em 60%, carga reduzida em ~12,5% e RIR 3–4)? Suas metas de calorias e macros permanecem inalteradas e o plano reverte automaticamente após 7 dias.
                </p>
                {error && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="bay-btn bay-btn-soft flex-1 justify-center"
                    onClick={() => setConfirmOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="bay-btn bay-btn-primary flex-1 justify-center"
                    onClick={handleConfirmDeload}
                  >
                    {busy ? 'Aplicando…' : 'Confirmar deload'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 2. Adaptive TDEE Diagnostic Card (NEVER auto-mutates calories) */}
      <section className="bay-card p-4 space-y-2.5" aria-label="TDEE adaptativo diagnóstico">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-rose-500/10 text-[#E63946]">
              <Flame className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                TDEE adaptativo (diagnóstico)
              </h3>
              <p className="text-[11px] text-[var(--muted-ink)]">
                {CONFIDENCE_LABELS[tdee.confidence]}
              </p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold tabular-nums text-[var(--ink)]">
            {tdee.tdeeKcal !== null ? `${intFmt.format(tdee.tdeeKcal)} kcal` : '—'}
          </span>
        </div>

        <p className="text-xs text-[var(--muted-ink)] leading-relaxed">{tdee.reason}</p>

        {tdee.tdeeKcal !== null && (
          <dl className="grid grid-cols-3 gap-2 text-center pt-1">
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2">
              <dt className="text-[10px] font-semibold text-[var(--muted-ink)]">Ingestão média</dt>
              <dd className="text-xs font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
                {tdee.avgIntakeKcal !== null ? `${intFmt.format(tdee.avgIntakeKcal)} kcal` : '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2">
              <dt className="text-[10px] font-semibold text-[var(--muted-ink)]">Plano atual</dt>
              <dd className="text-xs font-extrabold tabular-nums text-[var(--ink)] mt-0.5">
                {tdee.planTargetKcal !== null ? `${intFmt.format(tdee.planTargetKcal)} kcal` : '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-soft,rgba(148,163,184,0.1))] border border-[var(--line-soft)] px-2 py-2">
              <dt className="text-[10px] font-semibold text-[var(--muted-ink)]">Saldo vs TDEE</dt>
              <dd className="text-xs font-extrabold tabular-nums text-[var(--brand)] mt-0.5">
                {tdee.deltaVsPlanKcal !== null
                  ? `${tdee.deltaVsPlanKcal >= 0 ? '+' : ''}${intFmt.format(tdee.deltaVsPlanKcal)} kcal`
                  : '—'}
              </dd>
            </div>
          </dl>
        )}

        <p className="text-[11px] font-semibold text-[var(--muted-ink)] pt-1 border-t border-[var(--line-soft)]">
          Somente diagnóstico · incluído no pacote de revisão JSON, nunca altera suas calorias automaticamente.
        </p>
      </section>

      {/* 3. Empirical RIR Calibration Card */}
      <section className="bay-card p-4 space-y-2" aria-label="Calibração empírica de RIR">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                Calibração empírica de RIR
              </h3>
              <p className="text-[11px] text-[var(--muted-ink)]">
                Séries de calibração vs trabalho ({rir.samplesCount} comparações)
              </p>
            </div>
          </div>
          {rir.estimatedBiasRir !== null && (
            <span className="font-display text-base font-extrabold tabular-nums text-[var(--ink)]">
              {rir.estimatedBiasRir >= 0 ? '+' : ''}
              {rir.estimatedBiasRir.toFixed(1)} RIR
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--muted-ink)] leading-relaxed">{rir.summary}</p>
      </section>
    </div>
  );
};

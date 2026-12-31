import { PlanChanges } from './PlanChanges';
import { exitMenu, motionMs } from '@/components/movement';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  FileJson,
  TrendingUp,
  X,
} from 'lucide-react';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { PlanoAtivo } from '@/core/types/protocol';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

function collectExerciseIds(plan: PlanoAtivo): Set<string> {
  const ids = new Set<string>();
  for (const s of plan.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino) {
    for (const ex of s.exercicios) {
      ids.add(ex.exercicio_id);
    }
  }
  return ids;
}

function sumWeeklyVolume(plan: PlanoAtivo): number {
  return Object.values(
    plan.mesociclo_ativo.parametros_fixos_ciclo.volume_semanal_base_por_grupo
  ).reduce((acc, n) => acc + (Number(n) || 0), 0);
}

function formatDelta(prev: number, next: number, suffix = ''): string {
  const diff = Math.round((next - prev) * 10) / 10;
  if (diff === 0) return `0${suffix}`;
  return `${diff > 0 ? '+' : ''}${diff}${suffix}`;
}

export const SeasonRecapModal: React.FC = () => {
  const {
    activePlan,
    reviewOpen,
    reviewDue,
    setActiveTab,
    pendingPlanProposal,
    setReviewOpen,
    computeLocalReviewAggregates,
    installPendingPlanProposal,
    discardPendingPlanProposal,
  } = useBayGymStore(
    useShallow((s) => ({
      activePlan: s.activePlan,
      reviewOpen: s.reviewOpen,
      reviewDue: s.reviewDue,
      setActiveTab: s.setActiveTab,
      pendingPlanProposal: s.pendingPlanProposal,
      setReviewOpen: s.setReviewOpen,
      computeLocalReviewAggregates: s.computeLocalReviewAggregates,
      installPendingPlanProposal: s.installPendingPlanProposal,
      discardPendingPlanProposal: s.discardPendingPlanProposal,
    }))
  );

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [installing, setInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (reviewOpen) {
      setErrorMsg(null);
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
    } else if (dialog.open) {
      if(typeof dialog.animate === 'function' && motionMs() > 0){
        const exit=exitMenu(dialog)
        exit.onfinish=()=>dialog.close()
        return ()=>exit.cancel()
      }
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [reviewOpen]);

  const aggregates = useMemo(() => {
    if (!reviewOpen || !activePlan) return null;
    return computeLocalReviewAggregates();
  }, [reviewOpen, activePlan, computeLocalReviewAggregates]);

  const e1rmHighlights = useMemo(() => {
    if (!aggregates) return [];
    return Object.values(aggregates.exercicios)
      .filter((e) => e.e1rm_variacao_pct !== null || e.pronto_progressao_dupla)
      .slice(0, 5);
  }, [aggregates]);

  const totalDirectSets = useMemo(() => {
    if (!aggregates) return 0;
    return Object.values(aggregates.volume.volume_direto_verificado_por_grupo).reduce(
      (a, b) => a + b,
      0
    );
  }, [aggregates]);

  const totalEffectiveSets = useMemo(() => {
    if (!aggregates) return 0;
    return (
      Math.round(
        Object.values(aggregates.volume.volume_efetivo_verificado_por_grupo).reduce(
          (a, b) => a + b,
          0
        ) * 10
      ) / 10
    );
  }, [aggregates]);

  const diffSummary = useMemo(() => {
    if (!pendingPlanProposal) return null;
    const prev = pendingPlanProposal.previousPlan;
    const next = pendingPlanProposal.proposedPlan;
    const prevNut = prev.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria;
    const nextNut = next.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria;
    const prevHyd = prev.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml;
    const nextHyd = next.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml;

    const prevVol = sumWeeklyVolume(prev);
    const nextVol = sumWeeklyVolume(next);

    const prevExIds = collectExerciseIds(prev);
    const nextExIds = collectExerciseIds(next);
    const added = Array.from(nextExIds).filter((id) => !prevExIds.has(id));
    const removed = Array.from(prevExIds).filter((id) => !nextExIds.has(id));

    const latestHistory = next.historico_ajustes.find(entry => entry.versao === next.versao);

    return {
      prevNut,
      nextNut,
      prevHyd,
      nextHyd,
      prevVol,
      nextVol,
      added,
      removed,
      override: next.override_temporario,
      latestHistory,
    };
  }, [pendingPlanProposal]);

  const handleInstall = async () => {
    setErrorMsg(null);
    setInstalling(true);
    try {
      await installPendingPlanProposal();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível aplicar a nova versão.');
    } finally {
      setInstalling(false);
    }
  };

  return (
    <dialog
      onCancel={event=>{event.preventDefault();setReviewOpen(false)}}
      ref={dialogRef}
      aria-labelledby="season-recap-title"
      onClose={() => setReviewOpen(false)}
      className="p-0"
    >
      {activePlan && (
        <div className="p-4 space-y-4 max-h-[85dvh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b-2 border-[#111318] pb-3">
            <div>
              <span className="bay-pill bg-[#FFE4E6] text-[#9F1239]">
                <FlaskConical className="w-3.5 h-3.5" />
                {pendingPlanProposal
                  ? `Proposta para a versão ${pendingPlanProposal.proposedPlan.versao}`
                  : reviewDue
                    ? 'Revisão Científica Disponível!'
                    : activePlan.intervalo_revisao_dias ? `Revisão a cada ${activePlan.intervalo_revisao_dias} dias` : 'Revisão manual'}
              </span>
              <h1 id="season-recap-title" className="font-display font-bold text-lg mt-1">
                {pendingPlanProposal ? 'O que muda no seu plano' : 'Revisão do seu plano'}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              aria-label="Fechar revisão científica"
              className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bay-card-sm bg-[#FFE4E6] text-[#9F1239] p-3 text-xs font-bold"
            >
              {errorMsg}
            </div>
          )}

          {/* STEP 1: Local Deterministic Pre-Computed Aggregates */}
          {!pendingPlanProposal && aggregates && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] text-xs space-y-1">
                <p className="font-bold text-[#111318]">
                  Janela auditada: {aggregates.janela.inicio} → {aggregates.janela.fim} (
                  {aggregates.janela.total_dias} dias)
                </p>
                <p className="text-[#525866]">Seu aparelho calculou os resultados abaixo.</p>
              </div>

              {/* Adherence Grid: Registro vs Meta */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-white border-2 border-[#111318]">
                  <p className="font-bold text-[#525866]">Treinos</p>
                  <p className="font-mono-num font-bold text-base mt-0.5">
                    {aggregates.treinos.sessoes_concluidas}/{aggregates.treinos.sessoes_esperadas}
                  </p>
                  <p className="text-[11px] text-[#525866]">
                    Registro {aggregates.treinos.aderencia_registro_pct}% · Meta{' '}
                    {aggregates.treinos.aderencia_meta_pct === null
                      ? 'sem registro'
                      : aggregates.treinos.aderencia_meta_pct + '%'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white border-2 border-[#111318]">
                  <p className="font-bold text-[#525866]">Volume (Séries)</p>
                  <p className="font-mono-num font-bold text-base mt-0.5">
                    {totalDirectSets} diretas e {totalEffectiveSets} efetivas
                  </p>
                  <p className="text-[11px] text-[#525866]">
                    Não verificadas: {aggregates.volume.volume_nao_verificado_series}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white border-2 border-[#111318]">
                  <p className="font-bold text-[#525866]">Cardio Real</p>
                  <p className="font-mono-num font-bold text-base mt-0.5">
                    {aggregates.cardio.cardio_total_min_real} minutos
                  </p>
                  <p className="text-[11px] text-[#525866]">
                    {aggregates.cardio.cardio_sessoes_prescritas} prescritas e{' '}
                    {aggregates.cardio.cardio_sessoes_alternativas} alternativas
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white border-2 border-[#111318]">
                  <p className="font-bold text-[#525866]">Sono & Fadiga</p>
                  <p className="font-mono-num font-bold text-base mt-0.5">
                    {aggregates.sono.media_sono_horas !== null
                      ? `${aggregates.sono.media_sono_horas} horas`
                      : 'Sem registro'}{' '}
                    · Fadiga {aggregates.recuperacao.mediana_fadiga_1_5 ?? 'Sem registro'}
                  </p>
                  <p className="text-[11px] text-[#525866]">
                    Água média:{' '}
                    {aggregates.hidratacao.media_hidratacao_ml !== null
                      ? `${aggregates.hidratacao.media_hidratacao_ml} mililitros`
                      : 'Sem registro'}
                  </p>
                </div>
              </div>

              {/* Optional Weight Status */}
              <div className="p-3 rounded-xl bg-[#EEF1F8] border-2 border-[#111318] text-xs">
                <p className="font-bold flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#E63946]" />
                  Peso Corporal (Opcional):{' '}
                  {aggregates.peso.peso_status === 'valido'
                    ? `Válido (${aggregates.peso.tendencia_peso_kg_sem ?? 0} quilos por semana)`
                    : 'Estimativa automática indisponível por falta de pesagens. Você pode ajustar ou importar a meta.'}
                </p>
                {aggregates.recuperacao.congelar_revisao_por_excecao && (
                  <p className="text-[11px] font-bold text-amber-800 mt-1">
                    <ShieldAlert className="w-3.5 h-3.5 inline mr-1" />
                    Alta proporção de dias de exceção ({aggregates.recuperacao.pct_dias_excecao}%).
                    Revisão tenderá a preservar metas.
                  </p>
                )}
              </div>

              {/* e1RM Highlights */}
              {e1rmHighlights.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#525866]">
                    Força máxima estimada e progressão
                  </p>
                  <div className="space-y-1.5">
                    {e1rmHighlights.map((ex) => (
                      <div
                        key={ex.exercicio_id}
                        className="px-3 py-2 rounded-xl bg-white border border-[#111318] flex items-center justify-between text-xs"
                      >
                        <span className="font-bold truncate">
                          {getCatalogExercise(ex.exercicio_id)?.nome ?? ex.exercicio_id}
                        </span>
                        <span className="font-mono-num font-bold text-[#059669] shrink-0">
                          <TrendingUp className="w-3.5 h-3.5 inline mr-1" />
                          {ex.e1rm_variacao_pct !== null
                            ? `${ex.e1rm_variacao_pct}%`
                            : 'Meta atingida'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                className="bay-btn bay-btn-primary w-full"
                onClick={() => {
                  setReviewOpen(false);
                  setActiveTab('protocolo');
                  document.documentElement.scrollTop = 0;
                }}
              >
                <FileJson size={18} /> Revisar pelo arquivo do protocolo
              </button>
            </div>
          )}

          {/* STEP 2: Technical Report + Visual Diff vN -> vN+1 */}
          {pendingPlanProposal && diffSummary && (
            <div className="space-y-4">
              {/* Version & Override Status */}
              <div className="p-3.5 rounded-2xl bg-[#D1FAE5] border-2 border-[#111318] space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-display font-bold text-base text-[#064E3B]">
                  <span>Versão {pendingPlanProposal.previousPlan.versao}</span>
                  <ArrowRight className="w-4 h-4" />
                  <span>{pendingPlanProposal.proposedPlan.versao}</span>
                  <span className="bay-pill bg-white text-[#111318] ml-auto">
                    {pendingPlanProposal.proposedPlan.data_proxima_revisao
                      ? 'Revisão em ' + pendingPlanProposal.proposedPlan.data_proxima_revisao.slice(0, 10).split('-').reverse().join('/')
                      : 'Sem revisão agendada'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#065F46]">
                  {diffSummary.override?.ativo
                    ? `Ajuste temporário: ${diffSummary.override.tipo ?? 'deload'} (${diffSummary.override.motivo ?? 'recuperação'})`
                    : 'Ciclo normal de treino'}
                </p>
              </div>

              {/* Numeric Diff Table: Calories, Macros, Fiber, Hydration, Volume */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-[#525866]">
                  Mudanças nas metas diárias e nas séries semanais
                </p>
                {diffSummary.prevVol === diffSummary.nextVol &&
                  diffSummary.prevHyd === diffSummary.nextHyd &&
                  (
                    [
                      'calorias_kcal',
                      'proteina_g',
                      'carboidrato_g',
                      'gordura_g',
                      'fibras_g',
                    ] as const
                  ).every((k) => diffSummary.prevNut[k] === diffSummary.nextNut[k]) && (
                    <p className="text-sm">
                      As metas de alimentação, água e volume semanal continuam iguais.
                    </p>
                  )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {[
                    {
                      label: 'Calorias',
                      prev: diffSummary.prevNut.calorias_kcal,
                      next: diffSummary.nextNut.calorias_kcal,
                      unit: ' quilocalorias',
                    },
                    {
                      label: 'Proteína',
                      prev: diffSummary.prevNut.proteina_g,
                      next: diffSummary.nextNut.proteina_g,
                      unit: ' gramas',
                    },
                    {
                      label: 'Carboidratos',
                      prev: diffSummary.prevNut.carboidrato_g,
                      next: diffSummary.nextNut.carboidrato_g,
                      unit: ' gramas',
                    },
                    {
                      label: 'Gorduras',
                      prev: diffSummary.prevNut.gordura_g,
                      next: diffSummary.nextNut.gordura_g,
                      unit: ' gramas',
                    },
                    {
                      label: 'Fibras',
                      prev: diffSummary.prevNut.fibras_g,
                      next: diffSummary.nextNut.fibras_g,
                      unit: ' gramas',
                    },
                    {
                      label: 'Hidratação',
                      prev: diffSummary.prevHyd,
                      next: diffSummary.nextHyd,
                      unit: ' mililitros',
                    },
                    {
                      label: 'Volume semanal',
                      prev: diffSummary.prevVol,
                      next: diffSummary.nextVol,
                      unit: ' séries',
                    },
                  ]
                    .filter((row) => row.prev !== row.next)
                    .map((row) => (
                      <div
                        key={row.label}
                        className="p-2.5 rounded-xl bg-white border-2 border-[#111318]"
                      >
                        <p className="font-bold text-[#525866]">{row.label}</p>
                        <p className="font-mono-num font-bold text-sm text-[#111318]">
                          {row.prev} → {row.next}
                          {row.unit}
                        </p>
                        <span className="text-[10px] font-mono-num font-bold text-[#059669]">
                          Variação de {formatDelta(row.prev, row.next, row.unit)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Exercises Added / Swapped */}
              {(diffSummary.added.length > 0 || diffSummary.removed.length > 0) && (
                <div className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] space-y-1.5 text-xs">
                  <p className="font-bold">Alterações de Exercícios</p>
                  {diffSummary.added.length > 0 && (
                    <p className="text-[#065F46]">
                      <strong>+ Adicionados:</strong>{' '}
                      {diffSummary.added.map((id) => getCatalogExercise(id)?.nome ?? id).join(', ')}
                    </p>
                  )}
                  {diffSummary.removed.length > 0 && (
                    <p className="text-[#9F1239]">
                      <strong>− Substituídos/Removidos:</strong>{' '}
                      {diffSummary.removed
                        .map((id) => getCatalogExercise(id)?.nome ?? id)
                        .join(', ')}
                    </p>
                  )}
                </div>
              )}

              <PlanChanges before={pendingPlanProposal.previousPlan} after={pendingPlanProposal.proposedPlan} />

              {/* Scientific Report & Justification */}
              <div className="p-3.5 rounded-2xl bg-[#F5F6FA] border-2 border-[#111318] space-y-2 text-xs">
                <p className="font-display font-bold text-sm">Justificativa da revisão</p>
                {diffSummary.latestHistory?.justificativa_evidencia && (
                  <p className="text-[#111318] leading-relaxed">
                    {diffSummary.latestHistory.justificativa_evidencia}
                  </p>
                )}
                {pendingPlanProposal.summaryDiffMarkdown && pendingPlanProposal.summaryDiffMarkdown !== pendingPlanProposal.reportMarkdown && (
                  <p className="whitespace-pre-wrap break-words">
                    {pendingPlanProposal.summaryDiffMarkdown}
                  </p>
                )}
                <pre className="break-words whitespace-pre-wrap font-sans text-xs text-[#525866] leading-relaxed m-0">
                  {pendingPlanProposal.reportMarkdown}
                </pre>
              </div>

              {/* Install vs Discard */}
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleInstall()}
                  className="bay-btn bay-btn-primary w-full text-sm min-h-[52px]"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {installing
                    ? 'Aplicando…'
                    : `Aplicar versão ${pendingPlanProposal.proposedPlan.versao}`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    discardPendingPlanProposal();
                    setReviewOpen(false);
                  }}
                  className="bay-btn bay-btn-soft w-full text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Manter a versão {pendingPlanProposal.previousPlan.versao} por enquanto
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};

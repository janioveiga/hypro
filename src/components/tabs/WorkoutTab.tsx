import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { Exercise3DViewer } from '@/components/viewer3d/Exercise3DViewer';
import { getCatalogByGroup, getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { ResolvedExercise } from '@/core/engine/planResolver';
import type { ExerciseExecutionLog } from '@/core/types/logs';
import { useBayGymStore } from '@/state/useBayGymStore';
import { ActiveExerciseRunner } from './ActiveExerciseRunner';

export const WorkoutTab: React.FC = () => {
  const {
    activePlan,
    resolvedDay,
    selectedSessionId,
    disabledExercises,
    activeWorkoutSession,
    exerciseExecutions,
    setLogs,
    activeExerciseExecutionId,
    painAdvisories,
    doubleProgressionReady,
    selectSessionForToday,
    getEffectiveSessionForToday,
    ensureActiveWorkoutSession,
    openExerciseRunner,
    reorderExercise,
    swapExerciseForToday,
    completeExerciseDirect,
    toggleExerciseDisabled,
    finishWorkoutSession,
  } = useBayGymStore();

  const [expanded3dMap, setExpanded3dMap] = useState<Record<string, boolean>>({});
  const [swapTarget, setSwapTarget] = useState<{
    executionId: string;
    prescribed: ResolvedExercise;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const swapDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!activeWorkoutSession || activeWorkoutSession.status !== 'in_progress') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeWorkoutSession]);

  useEffect(() => {
    const dialog = swapDialogRef.current;
    if (!dialog) return;
    if (swapTarget) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [swapTarget]);

  const effectiveSession = getEffectiveSessionForToday();
  const allSessions = activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino ?? [];
  const disabledSet = useMemo(
    () => new Set(disabledExercises.map((d) => d.exercicio_id)),
    [disabledExercises]
  );

  // Executions belonging to active session (if started today for this session)
  const sessionExecutions = useMemo(() => {
    if (!activeWorkoutSession || !effectiveSession) return [];
    if (activeWorkoutSession.sessao_id !== effectiveSession.sessao_id) return [];
    return exerciseExecutions
      .filter((e) => e.session_id === activeWorkoutSession.id)
      .sort((a, b) => a.ordem_executada - b.ordem_executada);
  }, [activeWorkoutSession, effectiveSession, exerciseExecutions]);

  const prescribedById = useMemo(() => {
    const map = new Map<string, ResolvedExercise>();
    for (const ex of effectiveSession?.exercicios ?? []) {
      map.set(ex.exercicio_id, ex);
    }
    return map;
  }, [effectiveSession]);

  // Ordered display list: follows persisted ordem_executada when session exists, otherwise prescribed order
  const orderedCards = useMemo(() => {
    if (!effectiveSession) return [];
    if (sessionExecutions.length > 0) {
      return sessionExecutions
        .map((exec) => ({
          exec,
          prescribed: prescribedById.get(exec.exercicio_id),
        }))
        .filter((item): item is { exec: ExerciseExecutionLog; prescribed: ResolvedExercise } =>
          Boolean(item.prescribed)
        );
    }
    return effectiveSession.exercicios.map((prescribed) => ({
      exec: undefined as ExerciseExecutionLog | undefined,
      prescribed,
    }));
  }, [effectiveSession, sessionExecutions, prescribedById]);

  const elapsedWorkoutMin = useMemo(() => {
    if (!activeWorkoutSession || activeWorkoutSession.status !== 'in_progress') return null;
    return Math.max(0, Math.floor((nowMs - Date.parse(activeWorkoutSession.started_at)) / 60_000));
  }, [activeWorkoutSession, nowMs]);

  const swapAlternatives = useMemo(() => {
    if (!swapTarget) return [];
    return getCatalogByGroup(swapTarget.prescribed.grupo_primario).filter(
      (item) => !disabledSet.has(item.exercicio_id)
    );
  }, [swapTarget, disabledSet]);

  // If ActiveExerciseRunner is open, render it full-focus!
  if (activeExerciseExecutionId) {
    const exec = exerciseExecutions.find((e) => e.id === activeExerciseExecutionId);
    const prescribed = exec ? prescribedById.get(exec.exercicio_id) : undefined;
    if (exec && prescribed) {
      return (
        <ActiveExerciseRunner
          execution={exec}
          prescribed={prescribed}
          incluirCalibracaoRir={Boolean(resolvedDay?.incluirCalibracaoRir)}
          onClose={() => openExerciseRunner(null)}
        />
      );
    }
  }

  const handleOpenRunner = async (prescribed: ResolvedExercise, existingExec?: ExerciseExecutionLog) => {
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
      if (!ws) return;
      const latestExecs = useBayGymStore.getState().exerciseExecutions;
      targetExec = latestExecs.find(
        (e) => e.session_id === ws.id && e.exercicio_id === prescribed.exercicio_id
      );
    }
    if (targetExec) {
      openExerciseRunner(targetExec.id);
    }
  };

  const handleDirectComplete = async (prescribed: ResolvedExercise, existingExec?: ExerciseExecutionLog) => {
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
      if (!ws) return;
      targetExec = useBayGymStore
        .getState()
        .exerciseExecutions.find(
          (e) => e.session_id === ws.id && e.exercicio_id === prescribed.exercicio_id
        );
    }
    if (targetExec) {
      await completeExerciseDirect(targetExec.id);
    }
  };

  const handleOpenSwap = async (prescribed: ResolvedExercise, existingExec?: ExerciseExecutionLog) => {
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
      if (!ws) return;
      targetExec = useBayGymStore
        .getState()
        .exerciseExecutions.find(
          (e) => e.session_id === ws.id && e.exercicio_id === prescribed.exercicio_id
        );
    }
    if (targetExec) {
      setSwapTarget({ executionId: targetExec.id, prescribed });
    }
  };

  const handleReorder = async (
    prescribed: ResolvedExercise,
    direction: 'up' | 'down',
    existingExec?: ExerciseExecutionLog
  ) => {
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
      if (!ws) return;
      targetExec = useBayGymStore
        .getState()
        .exerciseExecutions.find(
          (e) => e.session_id === ws.id && e.exercicio_id === prescribed.exercicio_id
        );
    }
    if (targetExec) {
      await reorderExercise(targetExec.id, direction);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Session Selector Strip (works on Rest Days or when user swaps training day!) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {allSessions.map((s) => {
          const isSelected = (selectedSessionId ?? effectiveSession?.sessao_id) === s.sessao_id;
          const isTodayScheduled = resolvedDay?.session?.sessao_id === s.sessao_id;
          return (
            <button
              key={s.sessao_id}
              type="button"
              onClick={() => selectSessionForToday(s.sessao_id)}
              className={`shrink-0 min-h-[40px] px-3 py-1.5 rounded-xl border-2 border-[#111318] text-xs font-bold transition-all ${
                isSelected
                  ? 'bg-[#111318] text-white shadow-[0_2px_0_#E63946]'
                  : 'bg-white text-[#111318]'
              }`}
            >
              {s.nome.split('—')[0].trim()}
              {isTodayScheduled ? ' · Hoje' : ''}
            </button>
          );
        })}
      </div>

      {/* Rest Day Notice if no session scheduled today & none selected */}
      {!effectiveSession ? (
        <div className="bay-card p-5 text-center space-y-3">
          <span className="bay-pill bg-[#E0F2FE] text-[#0C4A6E]">
            🛡️ Dia de Descanso / Recuperação
          </span>
          <h2 className="font-display font-bold text-xl">
            Bateria em recarga hoje!
          </h2>
          <p className="text-sm text-[#525866]">
            {resolvedDay?.cardioPrescribedToday
              ? 'Hoje temos cardio leve prescrito na aba Cardio. Se preferir treinar musculação hoje, escolha qualquer sessão acima.'
              : 'Dia livre para sono, hidratação e proteína. Você também pode escolher qualquer sessão acima para adiantar.'}
          </p>
        </div>
      ) : (
        <>
          {/* Session Header Summary Card */}
          <div className="bay-card-accent p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="bay-pill bg-white text-[#111318]">
                    Semana {resolvedDay?.weekNumber ?? 1}
                  </span>
                  <span className="bay-pill bg-white text-[#111318]">
                    <Clock className="w-3 h-3" />
                    {effectiveSession.duracao_alvo_min} min
                  </span>
                  {resolvedDay?.overrideActive && (
                    <span className="bay-pill bg-[#E0F2FE] text-[#0C4A6E]">
                      🛡️ Deload Ativo
                    </span>
                  )}
                  {resolvedDay?.incluirCalibracaoRir && (
                    <span className="bay-pill bg-[#DBEAFE] text-[#1E3A8A]">
                      🧪 Calibração RIR
                    </span>
                  )}
                </div>
                <h2 className="font-display font-bold text-lg leading-snug">
                  {effectiveSession.nome}
                </h2>
              </div>

              {elapsedWorkoutMin !== null && (
                <span className="bay-pill bg-[#111318] text-white font-mono-num shrink-0">
                  ⏱ {elapsedWorkoutMin} min
                </span>
              )}
            </div>

            {activeWorkoutSession?.status === 'completed' &&
              activeWorkoutSession.sessao_id === effectiveSession.sessao_id && (
                <div className="flex items-center gap-2 text-xs font-bold bg-[#D1FAE5] text-[#064E3B] px-3 py-2 rounded-xl border-2 border-[#111318]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Treino concluído hoje ({activeWorkoutSession.tempo_total_treino_min ?? 0} min)! Ba-la-la-la! 👊
                </div>
              )}
          </div>

          {/* Exercise Cards */}
          <div className="space-y-3">
            {orderedCards.map(({ exec, prescribed }, idx) => {
              const executedId = exec?.substituted_exercicio_id ?? prescribed.exercicio_id;
              const catEx = getCatalogExercise(executedId);
              const displayName = catEx?.nome ?? prescribed.nome;
              const primaryGroup = catEx?.grupo_primario ?? prescribed.grupo_primario;
              const synergists = catEx?.grupos_sinergistas ?? prescribed.grupos_sinergistas;
              const isDisabled = disabledSet.has(prescribed.exercicio_id);
              const isDirectDone = Boolean(exec?.concluido_direto);
              const isReordered = Boolean(exec && exec.ordem_executada !== exec.ordem_prescrita);

              const loggedForThis = exec
                ? setLogs.filter((s) => s.exercise_execution_id === exec.id)
                : [];
              const completedWorkingCount = loggedForThis.filter(
                (s) => s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada'
              ).length;

              const painAdvisory = painAdvisories[executedId];
              const readyForLoadUp = Boolean(
                doubleProgressionReady[prescribed.exercicio_id] && !exec?.substituted_exercicio_id
              );
              const show3d = Boolean(expanded3dMap[prescribed.exercicio_id]);

              return (
                <motion.article
                  key={prescribed.exercicio_id}
                  layout
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className={`bay-card p-4 space-y-3 ${isDisabled ? 'opacity-65 bg-slate-100' : ''}`}
                >
                  {/* Card Top Row: Order + Name + Reorder Up/Down */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#111318] text-white font-mono-num text-xs font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base leading-tight">
                          {displayName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] font-mono-num font-bold text-[#111318] bg-[#EEF1F8] px-2 py-0.5 rounded-md">
                            {prescribed.series_alvo}× {prescribed.reps_alvo_min}–{prescribed.reps_alvo_max}
                          </span>
                          <span className="text-[11px] font-semibold text-[#525866]">
                            RIR {prescribed.rir_alvo_min}–{prescribed.rir_alvo_max} · {prescribed.descanso_alvo_seg}s
                          </span>
                          {catEx?.possui_modelo_3d && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700">
                              3D
                            </span>
                          )}
                          {isReordered && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                              Reordenado
                            </span>
                          )}
                        </div>
                        {exec?.substituted_exercicio_id && (
                          <p className="text-[11px] font-semibold text-[#E63946] mt-0.5">
                            Trocado hoje (original: {prescribed.nome})
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Up / Down Reorder Controls */}
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorder(prescribed, 'up', exec)}
                        aria-label={`Mover ${displayName} para cima`}
                        className="w-9 h-9 rounded-lg border-2 border-[#111318] bg-white flex items-center justify-center disabled:opacity-35"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedCards.length - 1}
                        onClick={() => handleReorder(prescribed, 'down', exec)}
                        aria-label={`Mover ${displayName} para baixo`}
                        className="w-9 h-9 rounded-lg border-2 border-[#111318] bg-white flex items-center justify-center disabled:opacity-35"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Double Progression Banner */}
                  {readyForLoadUp && !isDisabled && (
                    <div className="flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-xl bg-[#FFEDD5] border-2 border-[#111318] text-[#7C2D12]">
                      <TrendingUp className="w-4 h-4 text-[#FF6B00] shrink-0" />
                      Bateu o topo das reps! Suba a carga hoje (+2,5 kg) 🔥
                    </div>
                  )}

                  {/* Discreet Pain Gate Chip (NEVER giant modal!) */}
                  {painAdvisory && painAdvisory.zone !== 'verde' && painAdvisory.discreetNotice && (
                    <div
                      role="note"
                      className={`text-xs px-3 py-2 rounded-xl border flex items-start gap-2 ${
                        painAdvisory.zone === 'vermelho'
                          ? 'bg-rose-50 border-rose-300 text-rose-900'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{painAdvisory.discreetNotice}</span>
                    </div>
                  )}

                  {/* Status Chip if Direct Completed or Partially/Fully Logged */}
                  {isDirectDone && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Concluído direto · volume não verificado (+10 XP)
                    </div>
                  )}
                  {!isDirectDone && completedWorkingCount > 0 && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-[#D1FAE5] border border-[#111318] text-[#064E3B]">
                      <Sparkles className="w-3.5 h-3.5" />
                      {completedWorkingCount}/{prescribed.series_alvo} séries registradas
                    </div>
                  )}
                  {isDisabled && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700">
                      <Ban className="w-3.5 h-3.5" />
                      Desativado manualmente (não será prescrito na próxima revisão)
                    </div>
                  )}

                  {/* Technical Biomechanics Note + Toggle Objective 3D Viewer */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <p className="text-xs text-[#525866] line-clamp-2 flex-1">
                      {catEx?.cues_padrao ?? prescribed.notas_tecnicas_biomecanica}
                    </p>
                    <button
                      type="button"
                      aria-expanded={show3d}
                      onClick={() =>
                        setExpanded3dMap((prev) => ({
                          ...prev,
                          [prescribed.exercicio_id]: !prev[prescribed.exercicio_id],
                        }))
                      }
                      className="clinical-btn shrink-0"
                    >
                      <Dumbbell className="w-3.5 h-3.5" />
                      {catEx?.possui_modelo_3d ? '3D' : 'Mapa'}
                      {show3d ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Strictly Objective Clinical 3D Viewer / Anatomical Fallback */}
                  {show3d && (
                    <Exercise3DViewer
                      exercicioId={executedId}
                      nome={displayName}
                      grupoPrimario={primaryGroup}
                      gruposSinergistas={synergists}
                      possuiModelo3d={catEx?.possui_modelo_3d ?? prescribed.possui_modelo_3d}
                      glbAssetPath={catEx?.glb_asset_path}
                      cues={catEx?.cues_padrao ?? prescribed.notas_tecnicas_biomecanica}
                      compact
                    />
                  )}

                  {/* 4 Crisp Mobile-First Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleOpenRunner(prescribed, exec)}
                      className="bay-btn bay-btn-primary text-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {completedWorkingCount > 0 ? 'Continuar' : 'Iniciar'}
                    </button>

                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleDirectComplete(prescribed, exec)}
                      className="bay-btn bay-btn-soft text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isDirectDone ? 'Desfazer Direto' : 'Concluir Direto'}
                    </button>

                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleOpenSwap(prescribed, exec)}
                      className="bay-btn bay-btn-soft text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Trocar só hoje
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExerciseDisabled(prescribed.exercicio_id, !isDisabled)}
                      className="bay-btn bay-btn-soft text-xs"
                    >
                      {isDisabled ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                          Reativar
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5 text-slate-600" />
                          Desativar
                        </>
                      )}
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Finish Workout Button */}
          {activeWorkoutSession &&
            activeWorkoutSession.status === 'in_progress' &&
            activeWorkoutSession.sessao_id === effectiveSession.sessao_id && (
              <button
                type="button"
                onClick={() => finishWorkoutSession()}
                className="bay-btn bay-btn-ink w-full min-h-[54px] text-base"
              >
                <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                Finalizar Treino de Hoje
              </button>
            )}
        </>
      )}

      {/* Native <dialog> Modal for "Trocar só hoje" (Modern Web Guidance compliant!) */}
      <dialog
        ref={swapDialogRef}
        aria-labelledby="swap-dialog-title"
        onClose={() => setSwapTarget(null)}
        className="p-0"
      >
        {swapTarget && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#111318] pb-3">
              <div>
                <h1 id="swap-dialog-title" className="font-display font-bold text-base">
                  Trocar só hoje ({swapTarget.prescribed.grupo_primario})
                </h1>
                <p className="text-xs text-[#525866]">
                  Substituição pontual sem alterar o plano base.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                aria-label="Fechar seleção de exercício"
                className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-[55dvh] overflow-y-auto pr-1">
              {swapAlternatives.map((item) => {
                const isOriginal = item.exercicio_id === swapTarget.prescribed.exercicio_id;
                return (
                  <button
                    key={item.exercicio_id}
                    type="button"
                    onClick={async () => {
                      await swapExerciseForToday(
                        swapTarget.executionId,
                        item.exercicio_id,
                        'Troca pontual pelo usuário na sessão'
                      );
                      setSwapTarget(null);
                    }}
                    className="w-full text-left p-3 rounded-xl border-2 border-[#111318] bg-white hover:bg-[#F5F6FA] transition-colors flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-sm">
                        {item.nome}
                        {isOriginal ? ' (Original)' : ''}
                      </p>
                      <p className="text-[11px] text-[#525866]">
                        {item.equipamento} · carga axial {item.carga_axial}
                      </p>
                    </div>
                    {item.possui_modelo_3d && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 border border-slate-300">
                        3D
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};

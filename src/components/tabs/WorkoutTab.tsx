import { historyWorkoutTime } from '@/core/engine/history';
import { computeWorkoutElapsedMs } from '@/core/engine/metricsEngine';
import { useShallow } from 'zustand/react/shallow';
import { useVisibleClock } from '../useVisibleClock';
import { useExerciseDrag } from './useExerciseDrag';
import { exitMenu, celebration, timing, shift, useMotionOff } from '@/components/movement';
import { useModalDialog } from '@/components/useModalDialog';
import {Expand} from '@/components/Expand';
import { WorkoutMedal } from '../WorkoutMedal';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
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
import type { ExerciseExecutionLog, WorkoutSessionLog } from '@/core/types/logs';
import { DailyOverview } from '@/components/DayCards';
import { getLastExerciseForSession, useBayGymStore } from '@/state/useBayGymStore';
import { ActiveExerciseRunner } from './ActiveExerciseRunner';

function ElapsedMinutes({ session }: { session: WorkoutSessionLog }) {
  const paused = Boolean(session.paused_at);
  const origin = Date.parse(session.started_at) + (session.accumulated_paused_ms ?? 0);
  const now = useVisibleClock(paused ? null : origin, 60000);
  const elapsedMin = Math.max(0, Math.floor(computeWorkoutElapsedMs(session, now) / 60000));
  return (
    <>
      {' · '}
      {elapsedMin} {elapsedMin === 1 ? 'minuto' : 'minutos'} de treino
      {paused ? ' (pausado)' : ''}
    </>
  );
}

export const WorkoutTab: React.FC = () => {
  const {
    activePlan,
    resolvedDay,
    selectedSessionId,
    disabledExercises,
    workoutSessions,
    activeWorkoutSession,
    activeTimer,
    exerciseExecutions,
    setLogs,
    activeExerciseExecutionId,
    ephemeralPracticeExerciseId,
    painAdvisories,
    doubleProgressionReady,
    selectSessionForToday,
    getEffectiveSessionForToday,
    startWorkoutSession,
    ensureActiveWorkoutSession,
    openExerciseRunner,
    setEphemeralPracticeExerciseId,
    resumeExercise,
    reorderExercise,
    swapExerciseForToday,
    completeExerciseDirect,
    toggleExerciseDisabled,
    finishWorkoutSession,
    setActiveTab,
    todayIso,
  } = useBayGymStore(useShallow(s => ({
    activePlan: s.activePlan,
    todayIso: s.todayIso,
    resolvedDay: s.resolvedDay,
    selectedSessionId: s.selectedSessionId,
    disabledExercises: s.disabledExercises,
    workoutSessions: s.workoutSessions,
    activeWorkoutSession: s.activeWorkoutSession,
    activeTimer: s.activeTimer,
    exerciseExecutions: s.exerciseExecutions,
    setLogs: s.setLogs,
    activeExerciseExecutionId: s.activeExerciseExecutionId,
    ephemeralPracticeExerciseId: s.ephemeralPracticeExerciseId,
    painAdvisories: s.painAdvisories,
    doubleProgressionReady: s.doubleProgressionReady,
    selectSessionForToday: s.selectSessionForToday,
    getEffectiveSessionForToday: s.getEffectiveSessionForToday,
    startWorkoutSession: s.startWorkoutSession,
    ensureActiveWorkoutSession: s.ensureActiveWorkoutSession,
    openExerciseRunner: s.openExerciseRunner,
    setEphemeralPracticeExerciseId: s.setEphemeralPracticeExerciseId,
    resumeExercise: s.resumeExercise,
    reorderExercise: s.reorderExercise,
    swapExerciseForToday: s.swapExerciseForToday,
    completeExerciseDirect: s.completeExerciseDirect,
    toggleExerciseDisabled: s.toggleExerciseDisabled,
    finishWorkoutSession: s.finishWorkoutSession,
    setActiveTab: s.setActiveTab,
  })));

  const reducedMotion = useMotionOff();
  const opening = useRef(false);
  const [starting, setStarting] = useState(false);
  const [openError, setOpenError] = useState<{ id: string; source: 'hero' | 'card' } | null>(null);
  const [unstartedPrompt, setUnstartedPrompt] = useState<{
    kind: 'exercise' | 'direct' | 'swap' | 'reorder';
    prescribed: ResolvedExercise;
    reorderDirection?: number;
  } | null>(null);
  const unstartedDialogRef = useRef<HTMLDialogElement | null>(null);
  useModalDialog(unstartedDialogRef, Boolean(unstartedPrompt));

  const closeUnstartedPrompt = () => {
    const dialog = unstartedDialogRef.current;
    if (!dialog?.animate) {
      setUnstartedPrompt(null);
      return;
    }
    const anim = exitMenu(dialog);
    anim.onfinish = () => setUnstartedPrompt(null);
  };

  const lastRunner = useRef<string | null>(null);
  React.useLayoutEffect(() => {
    const previous = lastRunner.current;
    lastRunner.current = activeExerciseExecutionId;
    if (activeExerciseExecutionId || ephemeralPracticeExerciseId) {
      document.documentElement.scrollTop = 0;
    } else if (previous) {
      const button = document.getElementById('open-exercise-' + previous);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    }
  }, [activeExerciseExecutionId, ephemeralPracticeExerciseId]);
  const finishingRef = useRef(false);
  const summaryRef = useRef<HTMLElement | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  useEffect(() => {
    if (showSummary)
      summaryRef.current?.scrollIntoView?.({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
  }, [showSummary, reducedMotion]);
  const [expanded3dMap, setExpanded3dMap] = useState<Record<string, boolean>>({});
  const [swapTarget, setSwapTarget] = useState<{
    executionId: string;
    prescribed: ResolvedExercise;
  } | null>(null);

  const swapDialogRef = useRef<HTMLDialogElement | null>(null);
  useModalDialog(swapDialogRef, Boolean(swapTarget));

  const plansRef = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const el = plansRef.current;
      if (!el?.open) return;
      const target = event.target as Node | null;
      if (target && !el.contains(target)) {
        el.open = false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const el = plansRef.current;
      if (event.key === 'Escape' && el?.open) {
        event.preventDefault();
        el.open = false;
        (el.querySelector('summary') as HTMLElement | null)?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const closeSwap=()=>{
    const dialog=swapDialogRef.current;
    if(!dialog?.animate)return setSwapTarget(null)
    const anim=exitMenu(dialog)
    anim.onfinish=()=>setSwapTarget(null)
  }

  const effectiveSession = getEffectiveSessionForToday();
  const allSessions = activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino ?? [];
  const disabledSet = useMemo(
    () => new Set(disabledExercises.map((d) => d.exercicio_id)),
    [disabledExercises]
  );

  const todayKey = todayIso.slice(0, 10);
  const matchingSession = useMemo(() => {
    if (!effectiveSession) return null;
    if (
      activeWorkoutSession?.sessao_id === effectiveSession.sessao_id &&
      activeWorkoutSession.date.slice(0, 10) === todayKey
    ) {
      return activeWorkoutSession;
    }
    return (
      workoutSessions
        .filter((ws) => ws.date.slice(0, 10) === todayKey && ws.sessao_id === effectiveSession.sessao_id)
        .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0] ?? null
    );
  }, [activeWorkoutSession, effectiveSession, todayKey, workoutSessions]);

  // Executions belonging to matching session (today for this selected session)
  const sessionExecutions = useMemo(() => {
    if (!matchingSession || !effectiveSession) return [];
    return exerciseExecutions
      .filter((e) => e.session_id === matchingSession.id)
      .sort((a, b) => a.ordem_executada - b.ordem_executada);
  }, [matchingSession, effectiveSession, exerciseExecutions]);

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

  const sessionSets = useMemo(() => {
    const ids = new Set(sessionExecutions.map((execution) => execution.id));
    return setLogs.filter(
      (set) => ids.has(set.exercise_execution_id) && set.status_serie !== 'pulada'
    );
  }, [sessionExecutions, setLogs]);
  const sessionSetCount = sessionSets.length;
  const sessionTiming = matchingSession?.status === 'completed'
    ? historyWorkoutTime(matchingSession, sessionExecutions, sessionSets) : null;
  const minutes = sessionTiming?.seconds == null ? null : Math.max(1, Math.round(sessionTiming.seconds / 60));

  const handleFinish = async () => {
    if (
      finishingRef.current ||
      matchingSession?.status !== 'in_progress' ||
      activeWorkoutSession?.id !== matchingSession.id
    ) return;
    finishingRef.current = true;
    setFinishing(true);
    setFinishError(false);
    try {
      await finishWorkoutSession();
      if (useBayGymStore.getState().activeWorkoutSession?.status === 'completed') {
        setShowSummary(true);
      } else {
        setFinishError(true);
      }
    } catch {
      setFinishError(true);
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  };

  const swapAlternatives = useMemo(() => {
    if (!swapTarget) return [];
    return getCatalogByGroup(swapTarget.prescribed.grupo_primario).filter(
      (item) => !disabledSet.has(item.exercicio_id)
    );
  }, [swapTarget, disabledSet]);

  const done = matchingSession?.status === 'completed';
  const sessionInProgress = matchingSession?.status === 'in_progress';

  const handleStartWorkout = async () => {
    if (opening.current || !effectiveSession) return;
    opening.current = true;
    setStarting(true);
    setOpenError(null);
    try {
      const ws = await startWorkoutSession(effectiveSession.sessao_id);
      if (!ws) throw new Error('Treino indisponível');
    } catch {
      setOpenError({ id: effectiveSession.sessao_id, source: 'hero' });
    } finally {
      opening.current = false;
      setStarting(false);
    }
  };

  const handleOpenRunner = async (
    prescribed: ResolvedExercise,
    existingExec?: ExerciseExecutionLog,
    source: 'hero' | 'card' = 'card',
    forceOfficialStart = false
  ) => {
    if (!forceOfficialStart && source === 'card' && !sessionInProgress && !done) {
      setUnstartedPrompt({ kind: 'exercise', prescribed });
      return;
    }
    if (opening.current) return;
    opening.current = true;
    setStarting(true);
    setOpenError(null);
    try {
      let target = existingExec;
      if (!target) {
        const ws = forceOfficialStart
          ? await startWorkoutSession(effectiveSession?.sessao_id)
          : await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
        target = useBayGymStore.getState().exerciseExecutions.find(
          e => e.session_id === ws?.id && e.exercicio_id === prescribed.exercicio_id
        );
      }
      if (!target) throw new Error('Exercício indisponível');
      setEphemeralPracticeExerciseId(null);
      if (target.encerramento && matchingSession?.status === 'in_progress' && activeWorkoutSession?.id === matchingSession.id)
        await resumeExercise(target.id);
      else openExerciseRunner(target.id);
    } catch {
      setOpenError({ id: prescribed.exercicio_id, source });
    } finally {
      opening.current = false;
      setStarting(false);
    }
  };

  const handleDirectComplete = async (
    prescribed: ResolvedExercise,
    existingExec?: ExerciseExecutionLog,
    forceOfficialStart = false
  ) => {
    if (!forceOfficialStart && !sessionInProgress && !done) {
      setUnstartedPrompt({ kind: 'direct', prescribed });
      return;
    }
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = forceOfficialStart
        ? await startWorkoutSession(effectiveSession?.sessao_id)
        : await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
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

  const handleOpenSwap = async (
    prescribed: ResolvedExercise,
    existingExec?: ExerciseExecutionLog,
    forceOfficialStart = false
  ) => {
    if (!forceOfficialStart && !sessionInProgress && !done) {
      setUnstartedPrompt({ kind: 'swap', prescribed });
      return;
    }
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = forceOfficialStart
        ? await startWorkoutSession(effectiveSession?.sessao_id)
        : await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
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
    direction: number,
    existingExec?: ExerciseExecutionLog,
    forceOfficialStart = false
  ) => {
    if (!forceOfficialStart && !sessionInProgress && !done) {
      setUnstartedPrompt({ kind: 'reorder', prescribed, reorderDirection: direction });
      return;
    }
    let targetExec = existingExec;
    if (!targetExec) {
      const ws = forceOfficialStart
        ? await startWorkoutSession(effectiveSession?.sessao_id)
        : await ensureActiveWorkoutSession(effectiveSession?.sessao_id);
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

  const drag = useExerciseDrag(orderedCards.length, async (from, to) => {
    const card = orderedCards[from];
    await handleReorder(card.prescribed, to, card.exec);
  });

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

  // Ephemeral practice runner (zero DB writes)
  const ephemeralExercise = ephemeralPracticeExerciseId
    ? prescribedById.get(ephemeralPracticeExerciseId) ?? null
    : null;
  if (ephemeralExercise) {
    const ephemeralExec: ExerciseExecutionLog = {
      id: `ephemeral_exec_${ephemeralExercise.exercicio_id}`,
      session_id: 'ephemeral_session',
      exercicio_id: ephemeralExercise.exercicio_id,
      substituted_exercicio_id: null,
      substitution_reason: null,
      ordem_prescrita: 1,
      ordem_executada: 1,
      concluido_direto: false,
      prescribed_sets: ephemeralExercise.series_alvo,
      prescribed_reps_min: ephemeralExercise.reps_alvo_min,
      prescribed_reps_max: ephemeralExercise.reps_alvo_max,
      prescribed_rir_min: ephemeralExercise.rir_alvo_min,
      prescribed_rir_max: ephemeralExercise.rir_alvo_max,
      prescribed_rest_seg: ephemeralExercise.descanso_alvo_seg,
    };
    return (
      <ActiveExerciseRunner
        execution={ephemeralExec}
        prescribed={ephemeralExercise}
        incluirCalibracaoRir={Boolean(resolvedDay?.incluirCalibracaoRir)}
        ephemeral
        onClose={() => setEphemeralPracticeExerciseId(null)}
        onStartOfficialWorkout={async () => {
          await handleOpenRunner(ephemeralExercise, undefined, 'card', true);
        }}
      />
    );
  }

  const allDisabled = orderedCards.length > 0 && orderedCards.every(({ prescribed }) => disabledSet.has(prescribed.exercicio_id));
  const lastOpenedExecId = sessionInProgress && matchingSession ? getLastExerciseForSession(matchingSession.id) : null;
  const isActionable = (exec: ExerciseExecutionLog | undefined, prescribedId: string) =>
    !disabledSet.has(prescribedId) && !exec?.concluido_direto && !exec?.encerramento;
  const hasActiveTimer = (exec?: ExerciseExecutionLog) =>
    Boolean(
      exec &&
      matchingSession &&
      exec.session_id === matchingSession.id &&
      activeTimer &&
      (activeTimer.kind === 'workout_set' || activeTimer.kind === 'workout_rest') &&
      activeTimer.ref_id.startsWith(`${exec.id}:`)
    );
  const nextCard = orderedCards.find(({ exec, prescribed }) => hasActiveTimer(exec) && isActionable(exec, prescribed.exercicio_id))
    ?? (lastOpenedExecId
      ? orderedCards.find(({ exec, prescribed }) => exec?.id === lastOpenedExecId && isActionable(exec, prescribed.exercicio_id))
      : undefined)
    ?? orderedCards.find(({ exec, prescribed }) => {
      if (!isActionable(exec, prescribed.exercicio_id)) return false;
      const count = exec ? setLogs.filter((s) => s.exercise_execution_id === exec.id && s.tipo_serie !== 'aquecimento' && s.status_serie !== 'pulada').length : 0;
      return count < prescribed.series_alvo;
    })
    ?? orderedCards.find(({ exec, prescribed }) => isActionable(exec, prescribed.exercicio_id));
  return (
    <div className="hoje-layout">
      <div className="hoje-hero space-y-4">
      <section className="session" data-finished={done}>
        <div className="session-art" aria-hidden="true">
          <svg viewBox="0 0 340 154" fill="none">
            <g stroke="currentColor" opacity=".12" strokeWidth="1.5">
              {[0,1,2,3,4,5,6,7,8].map(i=><path key={i} d="M 0 170 Q 94 160 142 78 T 345 -20" transform={`translate(${i*11-45} ${i*7})`} />)}
            </g>
            <g transform="translate(200 76) rotate(-34)" fill="currentColor">
              <rect opacity=".18" x="-96" y="-8" width="192" height="16" rx="8"/>
              {[-1,1].map(side => <g key={side} transform={`scale(${side} 1)`}>
                <rect opacity=".22" x="39" y="-49" width="23" height="98" rx="9"/>
                <rect opacity=".28" x="66" y="-35" width="17" height="70" rx="8"/>
              </g>)}
            </g>
          </svg>
        </div>
        <div className="session-top flex items-center justify-between gap-2">
          <span className="eyebrow">Semana {resolvedDay?.weekNumber ?? 1}</span>
          {allSessions.length > 0 && <details ref={plansRef} className="plans">
            <summary>
              <span>{effectiveSession ? 'Trocar treino' : 'Escolher treino'}</span>
              <ChevronDown size={15} className="plans-chevron" aria-hidden="true" />
            </summary>
            <div className="bay-card" role="group" aria-label="Sessões disponíveis">
              {allSessions.map((s) => (
                <button
                  key={s.sessao_id}
                  type="button"
                  aria-pressed={(selectedSessionId ?? effectiveSession?.sessao_id) === s.sessao_id}
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    if (
                      activeWorkoutSession?.status === 'in_progress' &&
                      activeWorkoutSession.sessao_id !== s.sessao_id
                    ) {
                      const confirmed = window.confirm(
                        'Você tem um treino em andamento. Deseja alternar de sessão agora? Seu progresso atual permanecerá salvo e poderá ser retomado ao voltar.'
                      );
                      if (!confirmed) return;
                    }
                    selectSessionForToday(s.sessao_id);
                  }}
                >
                  <span>{s.nome}</span>
                  {resolvedDay?.session?.sessao_id === s.sessao_id && (
                    <small className="plans-today-tag">Hoje</small>
                  )}
                </button>
              ))}
            </div>
          </details>}
        </div>
        <h1>{effectiveSession?.nome.split('—').at(-1)?.trim() || 'Dia de descanso'}</h1>
        {done ? null : effectiveSession ? (
          <p>
            {orderedCards.length === 0
              ? 'Este treino ainda não tem exercícios cadastrados.'
              : allDisabled
                ? 'Todos os exercícios desta sessão estão desativados. Reative abaixo para treinar.'
                : <>{orderedCards.length} {orderedCards.length===1?"exercício":"exercícios"} · {effectiveSession.duracao_alvo_min} minutos previstos
                    {sessionInProgress && matchingSession && <ElapsedMinutes session={matchingSession} />}</>}
          </p>
        ) : (
          <p>
            {resolvedDay?.cardioPrescribedToday
              ? 'Você tem uma atividade leve na aba Cardio.'
              : !allSessions.length ? 'Acompanhe suas metas de alimentação, água e sono.' : 'Não há treino programado para hoje. Você pode escolher outra sessão acima.'}
          </p>
        )}
        {resolvedDay?.overrideActive && <p>Semana de recuperação com carga reduzida.</p>}
        {resolvedDay?.incluirCalibracaoRir && (
          <p>Hoje vamos conferir quantas repetições ainda cabem em cada série.</p>
        )}
        {effectiveSession && !done && !showSummary && nextCard && (
          <>
            <button
              type="button"
              disabled={starting}
              onClick={() =>
                sessionInProgress
                  ? void handleOpenRunner(nextCard.prescribed, nextCard.exec, 'hero')
                  : void handleStartWorkout()
              }
              className="session-cta bay-btn"
            >
              <Play size={16} fill="currentColor" aria-hidden="true" />
              {sessionInProgress ? 'Continuar treino' : 'Iniciar treino'}
            </button>
            {openError?.source === 'hero' && (
              <p role="alert" className="text-sm mt-2">
                {sessionInProgress
                  ? 'Não foi possível abrir o exercício. Confira o armazenamento e tente novamente.'
                  : 'Não foi possível iniciar o treino. Confira o armazenamento e tente novamente.'}
              </p>
            )}
          </>
        )}
        {effectiveSession && sessionInProgress && !done && !showSummary && !nextCard && orderedCards.length > 0 && !allDisabled && (
          <button
            type="button"
            disabled={finishing}
            onClick={handleFinish}
            className="session-cta bay-btn"
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            {finishing ? 'Finalizando…' : 'Finalizar treino'}
          </button>
        )}
        {effectiveSession && !done && !showSummary && orderedCards.length === 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('protocolo')}
            className="session-cta bay-btn"
          >
            Abrir Protocolo
          </button>
        )}
        {!effectiveSession && resolvedDay?.cardioPrescribedToday && (
          <button
            type="button"
            onClick={() => setActiveTab('cardio')}
            className="session-cta bay-btn"
          >
            <Play size={16} fill="currentColor" aria-hidden="true" />
            Abrir Cardio
          </button>
        )}
        {done && !showSummary && (
            <p>Treino concluído{minutes ? ' em ' + minutes + (minutes === 1 ? ' minuto' : ' minutos') : ''}.</p>
          )}
      </section>
      {showSummary && matchingSession?.status === 'completed' && (
        <motion.section
          ref={summaryRef}
          initial={reducedMotion ? {opacity:0} : { opacity: 0, y: shift(), scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={celebration()}
          role="status"
          aria-live="polite"
          className="win-panel rounded-3xl border border-[#dce6f5] bg-white p-5 shadow-sm"
        >
          <WorkoutMedal />
          <h2 className="text-2xl font-bold text-slate-900">Treino concluído!</h2>
          <p className="text-sm font-bold text-teal-700 mt-1">
            Sessão salva · +
            {resolvedDay?.overrideActive && resolvedDay.overrideApplied?.tipo === 'deload'
              ? 40
              : 25}{' '}
            pontos de experiência
          </p>
          <div className="my-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#f5f7ff] p-3">
              <strong className="block text-xl text-[#315df5]">
                {minutes ?? '—'}
              </strong>
              <span className="text-sm text-slate-600">
                {minutes === 1 ? 'minuto' : 'minutos'}{sessionTiming?.estimated ? ' · estimativa' : ' · tempo total'}
              </span>
            </div>
            <div className="rounded-2xl bg-[#f1fbfa] p-3">
              <strong className="block text-xl text-[#078f89]">{sessionSetCount}</strong>
              <span className="text-sm text-slate-600">séries registradas</span>
            </div>
          </div>
          {sessionExecutions.some((e) => e.concluido_direto) && (
            <p className="text-sm mb-4">
              Você usou a conclusão direta. As séries sem registro aparecem separadas nas métricas.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="bay-btn bay-btn-primary"
              onClick={() => {
                setActiveTab('metricas');
                document.documentElement.scrollTop = 0;
              }}
            >
              Ver métricas
            </button>
            <button
              type="button"
              className="bay-btn bay-btn-soft"
              onClick={() => setShowSummary(false)}
            >
              Fechar
            </button>
          </div>
        </motion.section>
      )}
      </div>
      <aside className="hoje-aside" aria-label="Resumo do dia">
        <DailyOverview training={sessionInProgress} />
      </aside>
      {effectiveSession && !showSummary && (
        <section className="hoje-exercises" aria-label="Exercícios de hoje">
          {orderedCards.length > 0 && <h2 className="hoje-exercises-title">Exercícios de hoje</h2>}
          {/* Exercise Cards */}
          <p role="status" className={drag.error ? "text-sm" : "sr-only"}>{drag.error || drag.message}</p>
          <div className="exercise-list" ref={drag.ref}>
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
                  {...drag.props(idx,displayName)}
                  layoutDependency={idx}
                  layout={reducedMotion ? false : 'position'}
                  transition={timing('snap')}
                  className={`bay-card exercise p-4 space-y-2 ${isDisabled ? 'exercise-disabled' : ''}`}
                >
                  <div className="exercise-row">
                    <span className="sequence">{idx + 1}</span>
                    <div>
                      <h3>{displayName}</h3>
                      <p>
                        {prescribed.series_personalizadas
                          ? (prescribed.series_alvo === 1 ? '1 série personalizada' : prescribed.series_alvo + ' séries personalizadas')
                          : <>{prescribed.series_alvo} séries de {prescribed.reps_alvo_min} a{' '}
                            {prescribed.reps_alvo_max} repetições</>}
                      </p>
                      {isReordered && <small>Ordem alterada</small>}
                      {exec?.substituted_exercicio_id && (
                        <p>Trocado hoje (original: {prescribed.nome})</p>
                      )}
                    </div>
                    <button
                      type="button"
                      id={exec ? 'open-exercise-' + exec.id : undefined}
                      disabled={starting || isDisabled || isDirectDone}
                      onClick={() => handleOpenRunner(prescribed, exec)}
                      className="bay-btn bay-btn-primary"
                    >
                      {done ? 'Ver séries' : exec?.encerramento ? 'Retomar exercício' : <><Play size={15} fill="currentColor" />
                      {completedWorkingCount > 0 ? 'Continuar' : 'Iniciar'}</>}
                    </button>
                  </div>
                  {openError?.source === 'card' && openError.id === prescribed.exercicio_id && (
                    <p role="alert">Não foi possível abrir o exercício. Confira o armazenamento e tente novamente.</p>
                  )}
                  {/* Double Progression Banner */}
                  {readyForLoadUp && !isDisabled && (
                    <div className="flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-xl bg-[#FFEDD5] border-2 border-[#111318] text-[#7C2D12]">
                      <TrendingUp className="w-4 h-4 text-[#FF6B00] shrink-0" />
                      Você atingiu a meta de repetições. Já pode aumentar a carga.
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
                  {exec?.encerramento && (
                    <div role="status" className="inline-flex items-center gap-1.5 text-sm font-bold">
                      <CheckCircle2 size={17} />
                      {exec.encerramento.tipo === 'concluido' ? 'Exercício concluído' : 'Encerrado antecipadamente'}
                    </div>
                  )}
                  {isDirectDone && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Concluído sem verificar as séries. Você ganhou 10 pontos.
                    </div>
                  )}
                  {completedWorkingCount > 0 && (!done || completedWorkingCount !== prescribed.series_alvo) && (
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

                  <details className="exercise-tools">
                    <summary>
                      Técnica e opções
                    </summary>
                    <div className="flex items-center gap-2 text-sm">
                      <p className="flex-1">
                        Deixe de {prescribed.rir_alvo_min} a {prescribed.rir_alvo_max} repetições em
                        reserva. Descanse {prescribed.descanso_alvo_seg} segundos entre as séries.
                      </p>
                    </div>

                    {/* Technical Biomechanics Note + Toggle Objective 3D Viewer */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <p className="text-xs text-[#525866]  flex-1">
                        {catEx?.cues_padrao ?? prescribed.notas_tecnicas_biomecanica}
                      </p>
                      <button
                        type="button"
                        aria-expanded={show3d}
                        data-model={catEx?.possui_modelo_3d || undefined}
                        onClick={() =>
                          setExpanded3dMap((prev) => ({
                            ...prev,
                            [prescribed.exercicio_id]: !prev[prescribed.exercicio_id],
                          }))
                        }
                        className="clinical-btn shrink-0"
                      >
                        <Dumbbell className="w-3.5 h-3.5" />
                        {catEx?.possui_modelo_3d ? 'Modelo 3D' : 'Mapa muscular'}
                      </button>
                    </div>

                    {/* Strictly Objective Clinical 3D Viewer / Anatomical Fallback */}
                    <Expand>{show3d && (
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
                    )}</Expand>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={done || isDisabled || Boolean(exec?.encerramento)}
                        onClick={() => handleDirectComplete(prescribed, exec)}
                        className="bay-btn bay-btn-soft text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isDirectDone ? 'Desfazer Direto' : 'Concluir Direto'}
                      </button>

                      <button
                        type="button"
                        disabled={
                          done || isDisabled || Boolean(exec?.encerramento) || loggedForThis.some((s) => s.status_serie !== 'pulada')
                        }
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
                  </details>
                </motion.article>
              );
            })}
          </div>

          {finishError && (
            <p role="alert" className="text-sm text-rose-700">
              Não foi possível salvar a alteração. Confira o armazenamento e tente novamente.
            </p>
          )}

          {/* Finish Workout Button */}
          {sessionInProgress && matchingSession && (
            <button
              type="button"
              onClick={handleFinish}
              disabled={finishing}
              className="bay-btn bay-btn-ink w-full min-h-[54px] text-base"
            >
              <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
              {finishing ? 'Finalizando…' : 'Finalizar Treino de Hoje'}
            </button>
          )}
        </section>
      )}

      {/* Native <dialog> Modal for "Trocar só hoje" (Modern Web Guidance compliant!) */}
      <dialog
        ref={swapDialogRef}
        aria-labelledby="swap-dialog-title"
        onCancel={e=>{e.preventDefault();closeSwap()}} onClose={() => setSwapTarget(null)}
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
                onClick={closeSwap}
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
                      closeSwap();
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
      {/* Native <dialog> prompt when starting a set or direct completion before starting the workout */}
      <dialog
        ref={unstartedDialogRef}
        aria-labelledby="unstarted-workout-title"
        onCancel={(e) => {
          e.preventDefault();
          closeUnstartedPrompt();
        }}
        onClose={() => setUnstartedPrompt(null)}
        className="workout-confirm-dialog p-0"
      >
        {unstartedPrompt && (
          <div className="workout-confirm-body">
            <h2 id="unstarted-workout-title" className="workout-confirm-title">
              Treino ainda não iniciado
            </h2>
            {unstartedPrompt.kind === 'exercise' ? (
              <>
                <p className="workout-confirm-copy">
                  Você ainda não iniciou o treino de hoje. Se fizer esta série agora sem iniciar o
                  treino, <strong>essa série não será registrada no banco de dados</strong> (nem
                  contará para seu histórico, progressão de carga ou XP).
                </p>
                <div className="workout-confirm-actions">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={async () => {
                      const target = unstartedPrompt.prescribed;
                      setUnstartedPrompt(null);
                      await handleOpenRunner(target, undefined, 'card', true);
                    }}
                    className="bay-btn bay-btn-primary w-full"
                  >
                    <Play size={15} fill="currentColor" aria-hidden="true" />
                    Iniciar treino
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => {
                      const target = unstartedPrompt.prescribed;
                      setUnstartedPrompt(null);
                      setEphemeralPracticeExerciseId(target.exercicio_id);
                    }}
                    className="bay-btn bay-btn-soft w-full"
                  >
                    Iniciar série sem registrar o treino
                  </button>
                  <button
                    type="button"
                    onClick={closeUnstartedPrompt}
                    className="bay-btn bay-btn-soft w-full"
                  >
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="workout-confirm-copy">
                  {unstartedPrompt.kind === 'swap'
                    ? 'Inicie o treino de hoje para trocar um exercício nesta sessão.'
                    : unstartedPrompt.kind === 'reorder'
                      ? 'Inicie o treino de hoje para salvar a nova ordem dos exercícios.'
                      : 'Inicie o treino de hoje para concluir exercícios e registrar seu progresso no banco de dados.'}
                </p>
                <div className="workout-confirm-actions">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={async () => {
                      const prompt = unstartedPrompt;
                      setUnstartedPrompt(null);
                      if (prompt.kind === 'swap') {
                        await handleOpenSwap(prompt.prescribed, undefined, true);
                      } else if (prompt.kind === 'reorder') {
                        await handleReorder(
                          prompt.prescribed,
                          prompt.reorderDirection ?? 0,
                          undefined,
                          true
                        );
                      } else {
                        await handleDirectComplete(prompt.prescribed, undefined, true);
                      }
                    }}
                    className="bay-btn bay-btn-primary w-full"
                  >
                    <Play size={15} fill="currentColor" aria-hidden="true" />
                    {unstartedPrompt.kind === 'swap'
                      ? 'Iniciar treino e trocar'
                      : unstartedPrompt.kind === 'reorder'
                        ? 'Iniciar treino e reordenar'
                        : 'Iniciar treino e concluir'}
                  </button>
                  <button
                    type="button"
                    onClick={closeUnstartedPrompt}
                    className="bay-btn bay-btn-soft w-full"
                  >
                    Cancelar
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
};

import { forecastLoad } from '@/core/engine/loadForecast';
import {setRatings,type SetRating} from '@/core/types/logs';
import type { IndividualSet } from '@/core/types/protocol';
import { setLabels } from '@/core/types/logs';
import { TimerNotice } from './TimerNotice';
import { useShallow } from 'zustand/react/shallow';
import { useVisibleClock } from '../useVisibleClock';
import {Expand} from '@/components/Expand';
import { ActivityTimerRing } from './ActivityTimerRing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motionMs, timing, useMotionOff } from '@/components/movement';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Clock,
  Dumbbell,
  Flame,
  History,
  Minus,
  Play,
  Plus,
  SkipForward,
  Square,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Exercise3DViewer } from '@/components/viewer3d/Exercise3DViewer';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { computeElapsedTimerSec, evaluateSetProximity } from '@/core/engine/metricsEngine';
import {
  computeBarbellPlates,
  estimateSetTargetSec,
  evaluateLiveSetPr,
  getEquipmentIncrementSpec,
  getPreviousSessionSets,
  playSoftRestChime,
} from '@/core/engine/workoutHelpers';
import type { ResolvedExercise } from '@/core/engine/planResolver';
import type {
  ActiveTimerSnapshot,
  ExerciseExecutionLog,
  RedFlag,
  RomRating,
  SetLog,
  SetType,
} from '@/core/types/logs';
import { TimerBusyError, useBayGymStore } from '@/state/useBayGymStore';
import { formatMmSs, genId } from '@/core/utils/timeAndId';

interface ActiveExerciseRunnerProps {
  execution: ExerciseExecutionLog;
  prescribed: ResolvedExercise;
  incluirCalibracaoRir: boolean;
  onClose: () => void;
  ephemeral?: boolean;
  onStartOfficialWorkout?: () => Promise<void>;
}

interface PlannedSetSlot {
  setIndex: number;
  tipo: SetType;
  label: string;
  suggestedLoadKg: number | null;
  repsLabel: string;
  restSeg: number;
  isExtra?: boolean;
  target?: IndividualSet;
}

const RED_FLAG_LABELS: Array<{ id: RedFlag; label: string }> = [
  { id: 'dor_subita_estalo', label: 'Dor súbita ou estalo' },
  { id: 'irradiacao_formigamento', label: 'Dor irradiada ou formigamento' },
  { id: 'inchaco_articular', label: 'Inchaço articular' },
  { id: 'perda_aguda_forca_rom', label: 'Perda súbita de força ou de amplitude' },
  { id: 'dor_noturna', label: 'Dor noturna persistente' },
];

const genSetId = () => genId('set');

export const ActiveExerciseRunner: React.FC<ActiveExerciseRunnerProps> = ({
  execution,
  prescribed,
  incluirCalibracaoRir,
  onClose,
  ephemeral = false,
  onStartOfficialWorkout,
}) => {
  const {
    setLogs, workoutSessions, exerciseExecutions,
    activeTimer,
    lastWorkingLoads,
    painAdvisories,
    startSetTimer,
    finishSetAndStartRest,
    finishExercise,
    activeWorkoutSession,
    toggleWorkoutPause,
    clearActiveTimer,
    adjustActiveRestTimer,
    logSet,
    deleteSetLog,
  } = useBayGymStore(useShallow(s => ({
    setLogs: s.setLogs,
    workoutSessions: s.workoutSessions, exerciseExecutions: s.exerciseExecutions,
    activeTimer: s.activeTimer,
    lastWorkingLoads: s.lastWorkingLoads,
    painAdvisories: s.painAdvisories,
    startSetTimer: s.startSetTimer,
    finishSetAndStartRest: s.finishSetAndStartRest,
    finishExercise: s.finishExercise,
    activeWorkoutSession: s.activeWorkoutSession,
    toggleWorkoutPause: s.toggleWorkoutPause,
    clearActiveTimer: s.clearActiveTimer,
    adjustActiveRestTimer: s.adjustActiveRestTimer,
    logSet: s.logSet,
    deleteSetLog: s.deleteSetLog,
  })));

  const [ephemeralSets, setEphemeralSets] = useState<SetLog[]>([]);
  const [ephemeralTimer, setEphemeralTimer] = useState<ActiveTimerSnapshot | null>(null);
  const effectiveTimer = ephemeral ? ephemeralTimer : activeTimer;
  const effectiveSetLogs = ephemeral ? ephemeralSets : setLogs;

  const parentSession = useMemo(
    () => workoutSessions.find((ws) => ws.id === execution.session_id) ?? null,
    [workoutSessions, execution.session_id]
  );
  const isCompletedSession = !ephemeral && parentSession?.status === 'completed';

  const executedExId = execution.substituted_exercicio_id ?? execution.exercicio_id;
  const catalogEx = getCatalogExercise(executedExId);
  const simple = useMotionOff();
  const displayName = catalogEx?.nome ?? prescribed.nome;
  const primaryGroup = catalogEx?.grupo_primario ?? prescribed.grupo_primario;
  const synergists = catalogEx?.grupos_sinergistas ?? prescribed.grupos_sinergistas;
  const painAdvisory = painAdvisories[executedExId];

  const equipmentSpec = useMemo(
    () => getEquipmentIncrementSpec(executedExId, prescribed.equipamento),
    [executedExId, prescribed.equipamento]
  );
  const [loadStep, setLoadStep] = useState<number>(equipmentSpec.primaryStep);
  const [barWeightKg, setBarWeightKg] = useState<number>(20);
  useEffect(() => {
    setLoadStep(equipmentSpec.primaryStep);
  }, [equipmentSpec.primaryStep]);

  const previousSummary = useMemo(
    () =>
      getPreviousSessionSets(
        executedExId,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        execution.session_id
      ),
    [executedExId, workoutSessions, exerciseExecutions, setLogs, execution.session_id]
  );

  const existingSets = useMemo(
    () =>
      effectiveSetLogs
        .filter((s) => s.exercise_execution_id === execution.id)
        .sort((a, b) => a.set_index - b.set_index),
    [effectiveSetLogs, execution.id]
  );

  const timerPrefix = `${execution.id}:`;
  const runnerTimer =
    effectiveTimer?.kind !== 'cardio' && effectiveTimer?.ref_id.startsWith(timerPrefix)
      ? effectiveTimer
      : null;
  const timedSetIndex = runnerTimer ? Number(runnerTimer.ref_id.slice(timerPrefix.length)) : 0;
  const plannedCount = prescribed.aquecimento_resolvido.length + Math.max(1, execution.prescribed_sets);
  const lastLoggedIndex = existingSets.at(-1)?.set_index ?? 0;
  const [extraCount, setExtraCount] = useState(() =>
    Math.max(0, timedSetIndex - plannedCount, lastLoggedIndex - plannedCount)
  );
  const [show3D, setShow3D] = useState(false);

  // Never inherit original exercise load or warmups when substituted_exercicio_id is active
  const workingReferenceLoad: number | null = execution.substituted_exercicio_id
    ? lastWorkingLoads[executedExId] ?? null
    : (prescribed.series_personalizadas?.[0]?.carga_alvo_kg ??
        lastWorkingLoads[executedExId] ??
        prescribed.ultima_carga_kg ??
        null);

  // Build planned slots: Warmups -> Working Sets (with optional final calibration) -> Extra Sets
  const slots = useMemo<PlannedSetSlot[]>(() => {
    const list: PlannedSetSlot[] = [];
    let idx = 1;

    for (const w of prescribed.aquecimento_resolvido) {
      const calcLoad =
        workingReferenceLoad !== null && workingReferenceLoad > 0
          ? Math.round(((workingReferenceLoad * w.pct_carga_trabalho) / 100) * 2) / 2
          : execution.substituted_exercicio_id
            ? null
            : w.carga_sugerida_kg;
      list.push({
        setIndex: idx,
        tipo: 'aquecimento',
        label: `Aquecimento ${idx} (${w.pct_carga_trabalho}%)`,
        suggestedLoadKg: calcLoad,
        repsLabel: w.reps,
        restSeg: w.descanso_seg,
      });
      idx += 1;
    }

    const totalWork = Math.max(1, execution.prescribed_sets);
    for (let w = 1; w <= totalWork; w += 1) {
      const planned = prescribed.series_personalizadas?.[w - 1];
      const target = planned && execution.substituted_exercicio_id
        ? { ...planned, carga_alvo_kg: null } : planned;
      const isCalibration =
        !target && w === totalWork &&
        incluirCalibracaoRir &&
        Boolean(catalogEx?.permite_serie_calibracao ?? prescribed.permite_serie_calibracao);
      list.push({
        setIndex: idx,
        target,
        tipo: target?.tipo_serie ?? (isCalibration ? 'calibracao' : 'trabalho'),
        label: target && target.tipo_serie !== 'trabalho'
          ? `Série ${w} · ${setLabels[target.tipo_serie]}`
          : isCalibration ? `Série ${w} · Calibração` : `Série ${w}`,
        suggestedLoadKg: target?.carga_alvo_kg ?? workingReferenceLoad,
        repsLabel: target ? String(target.reps_alvo) : `${execution.prescribed_reps_min}–${execution.prescribed_reps_max}`,
        restSeg: target?.descanso_seg ?? execution.prescribed_rest_seg,
      });
      idx += 1;
    }

    const loggedExtraCount = existingSets.filter((s) => s.status_serie === 'extra').length;
    const totalExtras = Math.max(extraCount, loggedExtraCount);
    for (let ex = 1; ex <= totalExtras; ex += 1) {
      list.push({
        setIndex: idx,
        tipo: 'trabalho',
        label: `Série extra ${ex}`,
        suggestedLoadKg: workingReferenceLoad,
        repsLabel: `${execution.prescribed_reps_min}–${execution.prescribed_reps_max}`,
        restSeg: execution.prescribed_rest_seg,
        isExtra: true,
      });
      idx += 1;
    }

    return list;
  }, [
    prescribed.series_personalizadas,
    execution.substituted_exercicio_id,
    prescribed.aquecimento_resolvido,
    prescribed.permite_serie_calibracao,
    catalogEx?.permite_serie_calibracao,
    execution.prescribed_sets,
    execution.prescribed_reps_min,
    execution.prescribed_reps_max,
    execution.prescribed_rest_seg,
    incluirCalibracaoRir,
    workingReferenceLoad,
    extraCount,
    existingSets,
  ]);

  const loggedByIndex = useMemo(() => {
    const map = new Map<number, SetLog>();
    for (const s of existingSets) {
      map.set(s.set_index, s);
    }
    return map;
  }, [existingSets]);

  const firstUnloggedSlot = useMemo(() => {
    return slots.find((sl) => !loggedByIndex.has(sl.setIndex)) ?? slots[slots.length - 1];
  }, [slots, loggedByIndex]);

  const pendingTimer =
    runnerTimer?.kind === 'workout_rest' && loggedByIndex.has(timedSetIndex) ? null : runnerTimer;
  const [selectedSetIndex, setSelectedSetIndex] = useState(() =>
    pendingTimer && slots.some((slot) => slot.setIndex === timedSetIndex)
      ? timedSetIndex
      : firstUnloggedSlot.setIndex
  );
  const currentSlot = slots.find((s) => s.setIndex === selectedSetIndex) ?? firstUnloggedSlot;

  const [phase, setPhase] = useState<'idle' | 'executing' | 'logging'>(() => {
    if (currentSlot.setIndex !== timedSetIndex) return 'idle';
    if (pendingTimer?.kind === 'workout_set') return 'executing';
    if (pendingTimer?.kind === 'workout_rest') return 'logging';
    return 'idle';
  });
  const [restSnapshot, setRestSnapshot] = useState<ActiveTimerSnapshot | null>(
    pendingTimer?.kind === 'workout_rest' ? pendingTimer : null
  );
  const timerTransition = useRef(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!confirmEnd) return;
    const timeout = window.setTimeout(() => {
      const panel = confirmation.current;
      if (!panel) return;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView?.({ block: 'center', behavior: simple ? 'instant' : 'smooth' });
    }, motionMs('expand'));
    return () => window.clearTimeout(timeout);
  }, [confirmEnd, simple]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [timerError, setTimerError] = useState('');
  const [prToast, setPrToast] = useState<string | null>(null);
  const formId = React.useId();

  const save = async (action: () => Promise<void>) => {
    if (timerTransition.current) return;
    timerTransition.current = true;
    setSaving(true);
    setSaveError(false);
    setTimerError('');
    try {
      await action();
    } catch {
      setSaveError(true);
    } finally {
      timerTransition.current = false;
      setSaving(false);
    }
  };
  const endExercise = () => save(() => finishExercise(execution.id));

  // Imported prescriptions can also use ranges such as "8–10".
  const warmupReps = Math.min(100, Number(currentSlot.repsLabel.match(/^\s*(\d+)/)?.[1]) || 8);

  const target = currentSlot.target;
  const plannedReps = target?.reps_alvo ?? (currentSlot.tipo === 'aquecimento' ? warmupReps : execution.prescribed_reps_min);
  const plannedReserve = target?.rir_alvo ?? (currentSlot.tipo === 'calibracao' ? 1 : execution.prescribed_rir_min);
  // 1-Hand Pre-filled Logger State (string shadows allow clean mobile backspace)
  const initialLoad = currentSlot.suggestedLoadKg ?? workingReferenceLoad ?? 0;
  const [cargaKg, setCargaKg] = useState<number>(initialLoad);
  const [cargaInput, setCargaInput] = useState<string>(String(initialLoad));
  const [reps, setReps] = useState<number>(plannedReps);
  const [repsInput, setRepsInput] = useState<string>(String(plannedReps));
  const [rir, setRir] = useState<number>(plannedReserve);
  const [rom, setRom] = useState<RomRating>('completa');
  const [rating, setRating] = useState<SetRating | null>(null);
  const [note, setNote] = useState('');
  const [fadigaAlta, setFadigaAlta] = useState(false);
  const [showPainPanel, setShowPainPanel] = useState(false);
  const [focusMode, setFocusMode] = useState(true);
  const [dorScore, setDorScore] = useState<number | null>(null);
  const [redFlags, setRedFlags] = useState<RedFlag[]>([]);

  const updateCarga = (nextVal: number) => {
    const safe = Math.max(0, nextVal);
    setCargaKg(safe);
    setCargaInput(String(safe));
  };

  const updateReps = (nextVal: number) => {
    const safe = Math.min(100, Math.max(0, Math.round(nextVal)));
    setReps(safe);
    setRepsInput(String(safe));
  };

  // Update defaults ONLY when switching slots (never wipe in-progress logging form on "Encerrar descanso"!)
  const lastSyncedKeyRef = useRef<string>('');
  useEffect(() => {
    const existing = loggedByIndex.get(currentSlot.setIndex);
    const syncKey = `${execution.id}:${currentSlot.setIndex}:${existing?.id ?? 'new'}:${existing?.carga_kg ?? ''}:${existing?.reps_feitas ?? ''}`;
    if (phase === 'logging' && lastSyncedKeyRef.current.startsWith(`${execution.id}:${currentSlot.setIndex}:`)) {
      return;
    }
    if (lastSyncedKeyRef.current === syncKey) return;
    lastSyncedKeyRef.current = syncKey;

    setRating(existing?.observacao_padrao ?? null);
    setNote(existing?.observacao_personalizada ?? '');
    if (existing) {
      const nextLoad = existing.carga_kg ?? currentSlot.suggestedLoadKg ?? workingReferenceLoad ?? 0;
      const nextReps = existing.reps_feitas ?? plannedReps;
      setCargaKg(nextLoad);
      setCargaInput(String(nextLoad));
      setReps(nextReps);
      setRepsInput(String(nextReps));
      setRir(existing.rir_real ?? plannedReserve);
      setRom(existing.amplitude_rom ?? 'completa');
      setFadigaAlta(existing.fadiga_alta_serie);
      setDorScore(existing.dor_0_10);
      setRedFlags(existing.red_flags ?? []);
    } else {
      const lastLoggedWorking = [...existingSets]
        .reverse()
        .find((s) => s.tipo_serie !== 'aquecimento' && s.carga_kg !== null);
      const baseLoad =
        currentSlot.tipo === 'aquecimento'
          ? currentSlot.suggestedLoadKg ??
            (workingReferenceLoad !== null ? Math.round((workingReferenceLoad * 0.5) * 2) / 2 : 0)
          : target?.carga_alvo_kg ?? lastLoggedWorking?.carga_kg ?? currentSlot.suggestedLoadKg ?? workingReferenceLoad ?? 0;
      setCargaKg(baseLoad);
      setCargaInput(String(baseLoad));
      setReps(plannedReps);
      setRepsInput(String(plannedReps));
      setRir(plannedReserve);
      setRom('completa');
      setFadigaAlta(false);
      setDorScore(null);
      setRedFlags([]);
      setShowPainPanel(false);
    }
  }, [
    execution.id,
    phase,
    currentSlot.setIndex,
    currentSlot.tipo,
    plannedReps, plannedReserve, target?.carga_alvo_kg,
    currentSlot.suggestedLoadKg,
    execution.prescribed_reps_min,
    execution.prescribed_rir_min,
    workingReferenceLoad,
    loggedByIndex,
    existingSets,
  ]);

  const clockTimer = runnerTimer;
  const now = useVisibleClock(clockTimer && !clockTimer.paused_at
    ? Date.parse(clockTimer.started_at) + (clockTimer.accumulated_paused_ms || 0) : null);
  const nowIso = new Date(now).toISOString();
  const timerMetrics = useMemo(() => {
    if (!effectiveTimer) return null;
    return computeElapsedTimerSec(effectiveTimer, nowIso);
  }, [effectiveTimer, nowIso]);

  const currentSetRef = `${timerPrefix}${currentSlot.setIndex}`;
  const isSetTimerActive =
    runnerTimer?.kind === 'workout_set' && runnerTimer.ref_id === currentSetRef;
  const isRestTimerActive = runnerTimer?.kind === 'workout_rest';

  // Play soft foreground Web Audio chime + vibration once when rest countdown reaches 00:00
  const chimedRestKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isRestTimerActive || !runnerTimer || !timerMetrics) return;
    const key = `${runnerTimer.ref_id}:${runnerTimer.started_at}:${runnerTimer.target_sec}`;
    if (
      timerMetrics.remainingSec === 0 &&
      timerMetrics.elapsedSec >= runnerTimer.target_sec &&
      chimedRestKeyRef.current !== key
    ) {
      chimedRestKeyRef.current = key;
      playSoftRestChime();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([90, 60, 120]);
        } catch {
          // ignore vibrate restrictions
        }
      }
    }
  }, [isRestTimerActive, runnerTimer, timerMetrics]);

  const barbellBreakdown = useMemo(() => {
    if (!equipmentSpec.supportsBarbellPlates) return null;
    return computeBarbellPlates(cargaKg, barWeightKg);
  }, [equipmentSpec.supportsBarbellPlates, cargaKg, barWeightKg]);

  const livePr = useMemo(
    () => evaluateLiveSetPr(cargaKg, reps, previousSummary),
    [cargaKg, reps, previousSummary]
  );

  const proximityTarget = useMemo(
    () => ({
      repsMin: target?.reps_alvo ?? execution.prescribed_reps_min,
      repsMax: target?.reps_alvo ?? execution.prescribed_reps_max,
      rirMin: currentSlot.tipo === 'calibracao' ? 0 : target?.rir_alvo ?? execution.prescribed_rir_min,
      rirMax: currentSlot.tipo === 'calibracao' ? 1 : target?.rir_alvo ?? execution.prescribed_rir_max,
      restSeg: currentSlot.restSeg,
    }),
    [execution, currentSlot, target]
  );

  const forecast = useMemo(() => {
    if (ephemeral || currentSlot.isExtra || currentSlot.tipo === 'aquecimento' ||
        loggedByIndex.has(currentSlot.setIndex) || activeWorkoutSession?.override_type_applied ||
        (painAdvisory && (painAdvisory.zone !== 'verde' || painAdvisory.latestPainScore)) ||
        dorScore || redFlags.length) return null;
    return forecastLoad({
      workoutSessions, exerciseExecutions, setLogs, execution,
      setIndex: currentSlot.setIndex, type: currentSlot.tipo,
      workIndex: currentSlot.setIndex - prescribed.aquecimento_resolvido.length,
      ...proximityTarget,
    });
  }, [ephemeral, currentSlot, loggedByIndex, activeWorkoutSession, painAdvisory, dorScore,
    redFlags.length, workoutSessions, exerciseExecutions, setLogs, execution,
    prescribed.aquecimento_resolvido.length, proximityTarget]);

  // Do NOT penalize proximity meter while rest timer is still running during logging
  const liveProximity = useMemo(() => {
    const completedRest = loggedByIndex.get(currentSlot.setIndex)?.descanso_real_seg ?? null;
    return evaluateSetProximity(
      {
        reps_feitas: reps,
        rir_real: rir,
        amplitude_rom: rom,
        descanso_real_seg: completedRest ?? currentSlot.restSeg,
      },
      proximityTarget
    );
  }, [reps, rir, rom, loggedByIndex, currentSlot.setIndex, currentSlot.restSeg, proximityTarget]);

  const upsertEphemeralSet = (record: SetLog) => {
    setEphemeralSets((prev) => {
      const idx = prev.findIndex((item) => item.id === record.id || item.set_index === record.set_index);
      return idx >= 0 ? prev.map((item, i) => (i === idx ? record : item)) : [...prev, record];
    });
  };

  const handleAdjustRest = async (deltaSec: number) => {
    if (ephemeral) {
      setEphemeralTimer((prev) =>
        prev && prev.kind === 'workout_rest'
          ? { ...prev, target_sec: Math.max(15, prev.target_sec + deltaSec) }
          : prev
      );
      return;
    }
    await adjustActiveRestTimer(deltaSec);
  };

  const handleDeleteCurrentSet = async () => {
    const existing = loggedByIndex.get(currentSlot.setIndex);
    if (!existing) return;
    if (ephemeral) {
      setEphemeralSets((prev) => prev.filter((item) => item.id !== existing.id));
    } else {
      await deleteSetLog(existing.id);
    }
    lastSyncedKeyRef.current = '';
    setPhase('idle');
  };

  const persistFinishedRest = async () => {
    if (ephemeral) {
      if (!ephemeralTimer || ephemeralTimer.kind !== 'workout_rest' || !ephemeralTimer.ref_id.startsWith(timerPrefix)) return;
      const index = Number(ephemeralTimer.ref_id.slice(timerPrefix.length));
      const elapsedSec = computeElapsedTimerSec(ephemeralTimer, new Date().toISOString()).elapsedSec;
      setEphemeralSets((prev) =>
        prev.map((item) => (item.set_index === index ? { ...item, descanso_real_seg: elapsedSec } : item))
      );
      return;
    }
    const timer = useBayGymStore.getState().activeTimer;
    if (!timer || timer.kind !== 'workout_rest' || !timer.ref_id.startsWith(timerPrefix)) return;
    const index = Number(timer.ref_id.slice(timerPrefix.length));
    const existing = useBayGymStore.getState().setLogs.find((item) => item.exercise_execution_id === execution.id && item.set_index === index);
    if (existing) {
      const slot = slots.find((item) => item.setIndex === index);
      await logSet({ ...existing, descanso_real_seg: computeElapsedTimerSec(timer, new Date().toISOString()).elapsedSec }, {
        rirMin: existing.meta_individual?.rir_alvo ?? execution.prescribed_rir_min, rirMax: existing.meta_individual?.rir_alvo ?? execution.prescribed_rir_max, restSeg: slot?.restSeg ?? currentSlot.restSeg,
      });
    }
  };

  const handleStartSet = () => save(async () => {
    if (isCompletedSession) return;
    try {
      await persistFinishedRest();
      const targetSec = estimateSetTargetSec(
        execution.prescribed_reps_min,
        execution.prescribed_reps_max,
        currentSlot.tipo
      );
      if (ephemeral) {
        setEphemeralTimer({
          kind: 'workout_set',
          ref_id: currentSetRef,
          started_at: new Date().toISOString(),
          paused_at: null,
          accumulated_paused_ms: 0,
          target_sec: targetSec,
        });
      } else {
        if (useBayGymStore.getState().activeWorkoutSession?.paused_at) {
          await toggleWorkoutPause();
        }
        await startSetTimer(execution.id, currentSlot.setIndex, targetSec);
      }
      setRestSnapshot(null);
      setFocusMode(true);
      setPhase('executing');
    } catch (error) {
      setTimerError(error instanceof TimerBusyError ? error.message :
        'Não foi possível iniciar a série. Confira o armazenamento e tente novamente.');
    }
  });

  const handleFinishSet = () => save(async () => {
    if (!isSetTimerActive) return;
    if (ephemeral) {
      const finishedIso = new Date().toISOString();
      const setElapsed = ephemeralTimer
        ? computeElapsedTimerSec(ephemeralTimer, finishedIso).elapsedSec
        : 0;
      const rest: ActiveTimerSnapshot = {
        kind: 'workout_rest',
        ref_id: currentSetRef,
        started_at: finishedIso,
        paused_at: null,
        accumulated_paused_ms: 0,
        target_sec: currentSlot.restSeg,
        set_execution: {
          started_at: ephemeralTimer?.started_at ?? finishedIso,
          elapsed_sec: setElapsed,
        },
      };
      setEphemeralTimer(rest);
      setRestSnapshot(rest);
      setPhase('logging');
      return;
    }
    if (useBayGymStore.getState().activeWorkoutSession?.paused_at) {
      await toggleWorkoutPause();
    }
    const rest = await finishSetAndStartRest(
      execution.id, currentSlot.setIndex, currentSlot.restSeg, displayName
    );
    setRestSnapshot(rest);
    setPhase('logging');
  });

  const handleSkipSet = async () => {
    if (isCompletedSession) return;
    const now = new Date().toISOString();
    const skipped: SetLog = {
      id: loggedByIndex.get(currentSlot.setIndex)?.id ?? genSetId(),
      exercise_execution_id: execution.id,
      set_index: currentSlot.setIndex,
      tipo_serie: currentSlot.tipo,
      ...(target && { meta_individual: target }),
      status_serie: 'pulada',
      carga_kg: null,
      reps_feitas: null,
      rir_real: null,
      tempo_execucao_serie_seg: null,
      descanso_real_seg: null,
      amplitude_rom: null,
      fadiga_alta_serie: false,
      dor_0_10: null,
      red_flags: [],
      started_at: now,
      finished_at: now,
    };
    if (ephemeral) {
      upsertEphemeralSet(skipped);
    } else {
      await logSet(skipped, {
        rirMin: proximityTarget.rirMin,
        rirMax: proximityTarget.rirMax,
        restSeg: currentSlot.restSeg,
      });
    }
    const nextSlot = slots.find(
      (s) => s.setIndex > currentSlot.setIndex && !loggedByIndex.has(s.setIndex)
    );
    if (nextSlot) setSelectedSetIndex(nextSlot.setIndex);
    setPhase('idle');
  };

  const saveCurrentSet = async () => {
    if (isCompletedSession) return;
    const savedAt = new Date().toISOString();
    const rest = restSnapshot?.ref_id === currentSetRef ? restSnapshot : null;
    const previous = loggedByIndex.get(currentSlot.setIndex);
    const executionSec = rest ? rest.set_execution?.elapsed_sec : previous?.tempo_execucao_serie_seg;
    let restSec = previous?.descanso_real_seg ?? null;
    if (rest) restSec = null; // The rest timer is still running; its partial duration is not a completed rest.

    const safeLoad = Math.max(0, cargaKg);
    const safeReps = Math.min(100, Math.max(0, reps));
    const prCheck =
      currentSlot.tipo !== 'aquecimento' ? evaluateLiveSetPr(safeLoad, safeReps, previousSummary) : null;

    const record: SetLog = {
      id: previous?.id ?? genSetId(),
      exercise_execution_id: execution.id,
      set_index: currentSlot.setIndex,
      tipo_serie: currentSlot.tipo,
      ...(target && { meta_individual: target }),
      status_serie: currentSlot.isExtra ? 'extra' : 'concluida',
      carga_kg: safeLoad,
      reps_feitas: safeReps,
      rir_real: currentSlot.tipo === 'aquecimento' ? null : rir,
      tempo_execucao_serie_seg: executionSec ?? null,
      descanso_real_seg: restSec,
      amplitude_rom: rom,
      fadiga_alta_serie: fadigaAlta,
      ...(rating ? {observacao_padrao: rating} : {}),
      ...(note.trim() ? {observacao_personalizada: note.trim()} : {}),
      dor_0_10: dorScore,
      red_flags: redFlags,
      started_at: rest?.set_execution?.started_at ?? rest?.started_at ?? previous?.started_at ?? savedAt,
      finished_at: rest?.started_at ?? previous?.finished_at ?? savedAt,
    };

    if (ephemeral) {
      upsertEphemeralSet(record);
    } else {
      await logSet(record, {
        rirMin: proximityTarget.rirMin,
        rirMax: proximityTarget.rirMax,
        restSeg: currentSlot.restSeg,
      });
    }

    if (prCheck && (prCheck.isLoadPr || prCheck.isE1rmPr) && prCheck.currentE1rm !== null) {
      setPrToast(
        prCheck.isLoadPr
          ? `Novo recorde de carga (${safeLoad.toLocaleString('pt-BR')} kg)!`
          : `Novo recorde de e1RM (${prCheck.currentE1rm.toLocaleString('pt-BR')} kg)!`
      );
    }

    const nextSlot = slots.find(
      (s) => s.setIndex > currentSlot.setIndex && !loggedByIndex.has(s.setIndex)
    );
    if (nextSlot) {
      setSelectedSetIndex(nextSlot.setIndex);
    }
    lastSyncedKeyRef.current = '';
    setPhase('idle');
  };

  const handleSaveSet = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const finish = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'finish';
    void save(async () => {
      await saveCurrentSet();
      setConfirmEnd(false);
      if (finish && !ephemeral) await finishExercise(execution.id);
    });
  };

  const toggleRedFlag = (rf: RedFlag) => {
    setRedFlags((prev) => (prev.includes(rf) ? prev.filter((x) => x !== rf) : [...prev, rf]));
  };

  const inFocus = phase === 'executing' && focusMode;
  const rirSummary = target
    ? `${target.rir_alvo} ${target.rir_alvo === 1 ? 'repetição' : 'repetições'} em reserva`
    : `${execution.prescribed_rir_min} a ${execution.prescribed_rir_max} repetições em reserva`;
  const setsSummary = target
    ? `${target.reps_alvo} repetições`
    : `${execution.prescribed_sets}× ${execution.prescribed_reps_min}–${execution.prescribed_reps_max}`;

  const painChip = painAdvisory && painAdvisory.zone !== 'verde' && painAdvisory.discreetNotice && (
    <div
      role="note"
      className={`text-xs px-3 py-2 rounded-xl border font-medium flex items-start gap-2 ${
        painAdvisory.zone === 'vermelho'
          ? 'bg-rose-50 border-rose-300 text-rose-900'
          : 'bg-amber-50 border-amber-300 text-amber-900'
      }`}
    >
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{painAdvisory.discreetNotice}</span>
    </div>
  );

  return (
    <motion.fieldset
      disabled={saving}
      data-direct-selection
      data-focus-mode={inFocus ? 'true' : undefined}
      initial={{ opacity: 0, scale: simple ? 1 : 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={timing('expand')}
      className="exercise-runner min-w-0 space-y-2.5 pb-6"
    >
      {/* Modo avulso banner (always visible, even in focus mode!) */}
      {ephemeral && (
        <div role="status" className="runner-ephemeral-banner bay-card-sm">
          <div className="min-w-0">
            <p className="text-xs font-bold">
              Modo avulso — essa série não será registrada no banco de dados.
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              Histórico, progressão de carga e XP só são salvos quando você inicia o treino.
            </p>
          </div>
          {onStartOfficialWorkout && (
            <button
              type="button"
              onClick={() => void save(onStartOfficialWorkout)}
              className="bay-btn bay-btn-primary text-xs px-3 shrink-0"
            >
              <Play size={13} fill="currentColor" aria-hidden="true" />
              Iniciar treino
            </button>
          )}
        </div>
      )}

      {/* Paused workout banner */}
      {!ephemeral && activeWorkoutSession?.status === 'in_progress' && activeWorkoutSession.paused_at && (
        <div role="status" className="runner-paused-banner bay-card-sm">
          <p className="text-xs font-bold">
            Treino pausado — retome para continuar o cronômetro global.
          </p>
          <button
            type="button"
            onClick={() => void save(async () => { await toggleWorkoutPause(); })}
            className="bay-btn bay-btn-soft text-xs px-3 shrink-0"
          >
            <Play size={13} fill="currentColor" aria-hidden="true" />
            Retomar treino
          </button>
        </div>
      )}

      {/* C1/C2: Compact Header (hidden while focus mode is active during execution) */}
      {!inFocus && (
        <>
          <div className="runner-header bay-card">
            <div className="runner-header-actions">
              <button
                type="button"
                onClick={onClose}
                className="bay-btn bay-btn-soft text-xs px-3"
                aria-label="Voltar para lista de exercícios"
              >
                Voltar
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {phase === 'executing' && !focusMode && (
                  <button
                    type="button"
                    onClick={() => setFocusMode(true)}
                    className="bay-btn bay-btn-soft text-xs px-3"
                  >
                    Modo concentração
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShow3D((v) => !v)}
                  aria-expanded={show3D}
                  data-model
                  className="bay-btn bay-btn-soft text-xs px-3"
                >
                  <Dumbbell className="w-4 h-4 text-[var(--brand)]" />
                  {show3D ? 'Ocultar demonstração' : 'Ver demonstração'}
                </button>
              </div>
            </div>

            <div className="runner-header-meta">
              <div className="min-w-0">
                <h2 className="font-display font-bold leading-tight">{displayName}</h2>
                {execution.substituted_exercicio_id && (
                  <p className="text-xs font-semibold text-[var(--muted-ink)] mt-0.5">
                    Troca de hoje no lugar de {prescribed.nome}
                  </p>
                )}
              </div>
              <span className="bay-pill bg-[var(--tint)] text-[var(--ink)] shrink-0">
                {currentSlot.label}
              </span>
            </div>

            <div className="runner-meta-line">
              <span>{setsSummary}</span>
              <span aria-hidden="true">·</span>
              <span>{rirSummary}</span>
              {!prescribed.series_personalizadas && incluirCalibracaoRir &&
                Boolean(catalogEx?.permite_serie_calibracao ?? prescribed.permite_serie_calibracao) && (
                  <span className="bay-pill bg-[#DBEAFE] text-[#1E3A8A]">
                    Última série: 0–1 em reserva
                  </span>
                )}
            </div>

            {/* Discreet Pain Gate Chip (NEVER blocking!) */}
            {painChip}
          </div>

          {/* Collapsible Objective 3D Viewer / Anatomical Map */}
          <Expand>{show3D && (
            <Exercise3DViewer
              exercicioId={executedExId}
              nome={displayName}
              grupoPrimario={primaryGroup}
              gruposSinergistas={synergists}
              possuiModelo3d={catalogEx?.possui_modelo_3d ?? prescribed.possui_modelo_3d}
              glbAssetPath={catalogEx?.glb_asset_path}
              cues={catalogEx?.cues_padrao ?? prescribed.notas_tecnicas_biomecanica}
              compact
            />
          )}</Expand>

          {/* Persistent Rest Banner (continues counting across screen locks & while filling form!) */}
          {phase !== 'executing' && isRestTimerActive && timerMetrics && (
            <motion.div
              initial={{ opacity: 0, scale: simple ? 1 : 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`runner-rest-banner bay-card-sm ${
                timerMetrics.exceededSec > 0 ? 'bg-[#FEF3C7] text-[#111318]' : 'bg-[#D1FAE5] text-[#064E3B]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide truncate">
                    {timerMetrics.exceededSec > 0
                      ? 'Tempo de descanso excedido'
                      : 'Descanso em andamento'}
                  </p>
                  <p className="font-mono-num text-lg font-bold leading-none mt-0.5">
                    {timerMetrics.exceededSec > 0
                      ? `+${formatMmSs(timerMetrics.exceededSec)}`
                      : formatMmSs(timerMetrics.remainingSec)}
                    <span className="text-xs font-sans font-semibold opacity-80 ml-2">
                      total {formatMmSs(timerMetrics.elapsedSec)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                {([-15, 15, 30] as const).map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => void handleAdjustRest(delta)}
                    aria-label={`${delta > 0 ? 'Adicionar' : 'Reduzir'} ${Math.abs(delta)} segundos de descanso`}
                    className="bay-btn bay-btn-soft text-[11px] font-mono-num px-2 min-h-[34px]"
                  >
                    {delta > 0 ? `+${delta}s` : `${delta}s`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    save(async () => {
                      await persistFinishedRest();
                      if (ephemeral) {
                        setEphemeralTimer(null);
                        setRestSnapshot(null);
                      } else {
                        await clearActiveTimer();
                      }
                    })
                  }
                  className="bay-btn bay-btn-soft text-xs px-3 shrink-0"
                >
                  Encerrar descanso
                </button>
              </div>
            </motion.div>
          )}

          {/* Set Slots Selector Strip + Extra Set button (hidden during logging when all buttons are disabled) */}
          {phase !== 'logging' && (
            <div className="w-full min-w-0 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--muted-ink)]">Séries deste exercício</span>
                {!isCompletedSession && (
                  <button
                    type="button"
                    disabled={phase !== 'idle'}
                    onClick={() => {
                      setExtraCount((c) => c + 1);
                      setSelectedSetIndex(slots.length + 1);
                      setPhase('idle');
                    }}
                    className="bay-pill bg-[var(--surface)] hover:bg-[var(--tint)] cursor-pointer text-[var(--ink)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Série extra
                  </button>
                )}
              </div>

              <div className="flex w-full min-w-0 gap-2 overflow-x-auto pt-1 px-1 pb-2">
                {slots.map((slot) => {
                  const done = loggedByIndex.get(slot.setIndex);
                  const active = slot.setIndex === currentSlot.setIndex;
                  const isSkipped = done?.status_serie === 'pulada';
                  const isExtra = slot.isExtra || done?.status_serie === 'extra';

                  return (
                    <button
                      key={slot.setIndex}
                      type="button"
                      disabled={phase !== 'idle'}
                      aria-pressed={active} data-set-slot data-selected={active || undefined}
                      onClick={() => setSelectedSetIndex(slot.setIndex)}
                      className={`shrink-0 min-h-[48px] px-3 py-1.5 rounded-xl border-2 text-left relative ${
                        active
                          ? 'set-slot-active text-white shadow-[0_3px_0_var(--ink)]'
                          : done
                            ? isSkipped
                              ? 'bg-slate-200 border-[#111318] text-slate-600 line-through'
                              : 'bg-[#D1FAE5] border-[#111318] text-[#064E3B]'
                            : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                        {active && <span className="selection-cue" aria-hidden="true" />}
                        {slot.label}
                        {isExtra && ' · Extra'}
                      </span>
                      <span className="block text-xs font-mono-num opacity-90">
                        {done
                          ? isSkipped
                            ? 'Pulada'
                            : `${done.carga_kg ?? 0} quilos · ${done.reps_feitas ?? 0} repetições`
                          : slot.suggestedLoadKg != null
                            ? `${slot.suggestedLoadKg} quilos · ${slot.repsLabel} repetições`
                            : `${slot.repsLabel} repetições`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Main Active Set Stage */}
      <div className="runner-stage bay-card p-4 space-y-3">
        {inFocus ? (
          <>
            <div className="runner-focus-bar">
              <div className="min-w-0">
                <strong className="truncate">{displayName}</strong>
                <small>{currentSlot.label}</small>
              </div>
              <button
                type="button"
                onClick={() => setFocusMode(false)}
                className="bay-btn bay-btn-soft text-xs px-3 shrink-0"
              >
                Sair da concentração
              </button>
            </div>
            {painChip}
          </>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div>
              {currentSlot.tipo !== 'aquecimento' && (
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted-ink)]">
                  {currentSlot.tipo === 'calibracao'
                    ? 'Calibração com zero ou uma repetição em reserva'
                    : currentSlot.isExtra
                      ? 'Série extra'
                      : target ? 'Série válida' : 'Série de trabalho'}
                </p>
              )}
              <h3 className="font-display font-bold text-lg">{currentSlot.label}</h3>
              {currentSlot.tipo === 'drop_set' && <p className="text-sm">Ao reduzir a carga, registre a inicial e some as repetições de toda a série.</p>}
              {currentSlot.tipo === 'ate_falha' && <p className="text-sm">Ajuste a reserva ao esforço real, mesmo se parar antes da falha.</p>}
            </div>

            {phase === 'idle' && !isCompletedSession && (
              <button
                type="button"
                onClick={() => save(handleSkipSet)}
                className="bay-btn bay-btn-soft text-xs px-3"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Pular
              </button>
            )}
          </div>
        )}

        {prToast && (
          <div
            role="status"
            className="bay-card-sm bg-[#FEF3C7] text-[#78350F] px-3 py-2 text-xs font-bold flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#B45309] shrink-0" />
              {prToast}
            </span>
            <button
              type="button"
              onClick={() => setPrToast(null)}
              className="text-inherit font-bold underline bg-transparent border-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {isCompletedSession && (
          <div
            role="status"
            className="bay-card-sm bg-[var(--surface-subtle)] text-[var(--muted-ink)] px-3 py-2 text-xs font-semibold"
          >
            Treino concluído (somente leitura). Para editar séries já finalizadas, use a aba Histórico.
          </div>
        )}

        {/* Inline Previous Session Set-by-Set History */}
        {!inFocus && previousSummary && (
          <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--line-soft)] px-3 py-2 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[var(--muted-ink)]">
              <span className="inline-flex items-center gap-1">
                <History className="w-3.5 h-3.5" />
                Última sessão ({previousSummary.date.slice(8, 10)}/{previousSummary.date.slice(5, 7)})
              </span>
              {previousSummary.bestE1rm !== null && (
                <span className="font-mono-num">
                  Recorde e1RM: {previousSummary.bestE1rm.toLocaleString('pt-BR')} kg
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {previousSummary.sets.map((s) => (
                <span
                  key={s.set_index}
                  className="text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line-soft)]"
                >
                  {s.carga_kg ?? 0}kg × {s.reps_feitas ?? 0}
                  {s.rir_real !== null ? ` (RIR ${s.rir_real})` : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* STAGE 1: Ready to Start */}
        {phase === 'idle' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--line-soft)]">
                <span className="block text-xs font-bold text-[var(--muted-ink)]">{target?.carga_alvo_kg != null ? 'Meta do plano' : 'Carga de referência'}</span>
                <span className="font-mono-num text-base font-bold">
                  {currentSlot.suggestedLoadKg != null
                    ? `${currentSlot.suggestedLoadKg} quilos`
                    : workingReferenceLoad != null
                      ? `${workingReferenceLoad} quilos`
                      : 'Definir'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--line-soft)]">
                <span className="block text-xs font-bold text-[var(--muted-ink)]">Meta de repetições</span>
                <span className="font-mono-num text-base font-bold">{currentSlot.repsLabel}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--line-soft)]">
                <span className="block text-xs font-bold text-[var(--muted-ink)]">Descanso</span>
                <span className="font-mono-num text-base font-bold">{currentSlot.restSeg} segundos</span>
              </div>
            </div>

            {currentSlot.tipo !== 'aquecimento' && !target && (() => {
              const equipment = catalogEx?.equipamento ?? prescribed.equipamento ?? '';
              const isDumbbellExercise = equipment === 'halteres';
              const isLightJumpHint =
                isDumbbellExercise ||
                (workingReferenceLoad !== null &&
                  workingReferenceLoad > 0 &&
                  workingReferenceLoad <= 16 &&
                  equipment !== 'barra' &&
                  equipment !== 'peso_corporal');
              return (
                <div className="runner-progression-guide text-xs">
                  <p>
                    <strong>Progressão dupla:</strong> mantenha a carga e suba as repetições até{' '}
                    {execution.prescribed_reps_max} com técnica limpa (RIR {execution.prescribed_rir_min}–
                    {execution.prescribed_rir_max}). Ao bater o topo com controle, aumente a carga na próxima sessão.
                  </p>
                  {isLightJumpHint && (
                    <p className="runner-dumbbell-tip">
                      Halteres/salto grande: se o próximo peso ficar pesado demais, estenda até +2 repetições (
                      {execution.prescribed_reps_max + 2} reps) antes de subir a carga.
                    </p>
                  )}
                </div>
              );
            })()}

            {forecast?.kg != null && (
              <div className="runner-forecast text-sm" role="status">
                <strong>Previsão de carga · {forecast.kg.toLocaleString('pt-BR')} kg</strong>
                <p>{forecast.reason}</p>
                <p>Baseada em {forecast.sessions} {forecast.sessions === 1 ? 'sessão' : 'sessões'}.</p>
              </div>
            )}

            {!isCompletedSession && (
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={handleStartSet}
                  className="bay-btn bay-btn-primary w-full min-h-[54px] text-base"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Iniciar série
                </button>
                {timerError && <TimerNotice message={timerError} clear={() => setTimerError('')} />}
                <button
                  type="button"
                  onClick={() => {
                    setTimerError('');
                    setRestSnapshot(null);
                    setPhase('logging');
                  }}
                  className="bay-btn bay-btn-soft w-full text-xs"
                >
                  Registrar série sem cronômetro
                </button>
                {loggedByIndex.has(currentSlot.setIndex) && (
                  <button
                    type="button"
                    onClick={() => void save(handleDeleteCurrentSet)}
                    className="bay-btn bay-btn-soft w-full text-xs text-[#E63946]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir série registrada
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* STAGE 2: Executing Set */}
        {phase === 'executing' && (
          <div className="space-y-4 text-center py-2">
            <div className="inline-flex items-center gap-2 bay-pill bg-[var(--tint)] text-[var(--ink)]">
              <Flame className="w-4 h-4 text-[var(--brand)] animate-pulse" />
              Série em andamento
            </div>

            <ActivityTimerRing label={displayName} time={formatMmSs(isSetTimerActive && timerMetrics ? timerMetrics.elapsedSec : 0)} progress={isSetTimerActive && timerMetrics && runnerTimer ? timerMetrics.elapsedSec / runnerTimer.target_sec : 0} caption={runnerTimer ? `Previsão: ${new Date(Date.parse(runnerTimer.started_at) + runnerTimer.target_sec * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Cronômetro iniciado'} />

            <button
              type="button"
              onClick={() => { setConfirmEnd(false); void handleFinishSet(); }}
              disabled={!isSetTimerActive}
              className="bay-btn bay-btn-ink w-full min-h-[56px] text-base"
            >
              <Square className="w-4 h-4 fill-current text-current" />
              Finalizar série e iniciar descanso
            </button>
          </div>
        )}

        {/* STAGE 3: 1-Hand Fast Logger (while rest timer runs!) */}
        {phase === 'logging' && (
          <form id={formId} onSubmit={handleSaveSet} className="runner-form space-y-4">
            {/* C7: Integrated Forecast + optional load application without altering plan targets */}
            {forecast?.kg != null && (
              <div className="runner-forecast text-sm" role="status">
                <strong>Previsão de carga · {forecast.kg.toLocaleString('pt-BR')} kg</strong>
                <p>{forecast.reason}</p>
                <p>Baseada em {forecast.sessions} {forecast.sessions === 1 ? 'sessão' : 'sessões'}.</p>
                <button
                  type="button"
                  className="bay-btn bay-btn-soft w-full mt-1"
                  onClick={() => updateCarga(forecast.kg!)}
                >
                  Usar previsão de {forecast.kg.toLocaleString('pt-BR')} kg
                </button>
              </div>
            )}

            {/* C3: Emphasized Primary Inputs (Load & Reps) */}
            <div className="runner-primary-inputs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label htmlFor="set-carga" className="block">
                    {equipmentSpec.isBodyweight
                      ? 'Sobrecarga adicional em quilogramas'
                      : 'Carga em quilogramas'}
                  </label>
                  {equipmentSpec.steps.length > 1 && (
                    <div className="flex items-center gap-1" role="group" aria-label="Incremento de carga">
                      {equipmentSpec.steps.map((stepVal) => (
                        <button
                          key={stepVal}
                          type="button"
                          aria-pressed={loadStep === stepVal}
                          onClick={() => setLoadStep(stepVal)}
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-mono-num font-bold cursor-pointer ${
                            loadStep === stepVal
                              ? 'bg-[#111318] text-white border-[#111318]'
                              : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
                          }`}
                        >
                          ±{String(stepVal).replace('.', ',')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="load-step-row">
                  <button
                    type="button"
                    onClick={() =>
                      updateCarga(Math.max(0, Math.round((cargaKg - loadStep) * 10000) / 10000))
                    }
                    className="bay-btn bay-btn-soft load-step-btn min-h-[48px] min-w-[48px] font-mono-num text-sm"
                    aria-label={`Diminuir carga em ${String(loadStep).replace('.', ',')} quilogramas`}
                  >
                    −{String(loadStep).replace('.', ',')}
                  </button>
                  <input
                    id="set-carga"
                    name="carga_kg"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    value={cargaInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setCargaInput(raw);
                      if (raw.trim() === '') {
                        setCargaKg(0);
                      } else {
                        const parsed = Number(raw);
                        if (Number.isFinite(parsed) && parsed >= 0) setCargaKg(parsed);
                      }
                    }}
                    onBlur={() => setCargaInput(String(cargaKg))}
                    className="bay-input text-center font-mono-num font-bold text-xl min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateCarga(Math.round((cargaKg + loadStep) * 10000) / 10000)
                    }
                    className="bay-btn bay-btn-soft load-step-btn min-h-[48px] min-w-[48px] font-mono-num text-sm"
                    aria-label={`Aumentar carga em ${String(loadStep).replace('.', ',')} quilogramas`}
                  >
                    +{String(loadStep).replace('.', ',')}
                  </button>
                </div>
                {equipmentSpec.isBodyweight && (
                  <p className="text-[11px] text-[var(--muted-ink)]">
                    Peso corporal: deixe 0 kg ou informe apenas a sobrecarga adicionada.
                  </p>
                )}
                {barbellBreakdown && (
                  <div className="flex items-center justify-between gap-2 text-[11px] bg-[var(--surface-subtle)] border border-[var(--line-soft)] rounded-lg px-2.5 py-1.5">
                    <span className="font-mono-num">
                      <strong>Anilhas/lado</strong> (barra {barWeightKg}kg):{' '}
                      {barbellBreakdown.platesPerSide.length > 0
                        ? barbellBreakdown.platesPerSide
                            .map((p) => String(p).replace('.', ','))
                            .join(' + ') + ' kg'
                        : 'só a barra'}
                      {barbellBreakdown.remainderKg > 0
                        ? ` (+${barbellBreakdown.remainderKg}kg ajuste)`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBarWeightKg((b) => (b === 20 ? 15 : b === 15 ? 10 : 20))
                      }
                      className="text-[10px] font-bold underline bg-transparent border-0 cursor-pointer shrink-0 text-[var(--ink)]"
                    >
                      Barra {barWeightKg}kg
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="set-reps" className="block">
                  Repetições feitas · Meta de {currentSlot.repsLabel}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateReps(Math.max(0, reps - 1))}
                    className="bay-btn bay-btn-soft px-4 min-h-[48px]"
                    aria-label="Diminuir 1 repetição"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="set-reps"
                    name="reps_feitas"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={repsInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setRepsInput(raw);
                      if (raw.trim() === '') {
                        setReps(0);
                      } else {
                        const parsed = Math.min(100, Math.max(0, Math.round(Number(raw))));
                        if (Number.isFinite(parsed)) setReps(parsed);
                      }
                    }}
                    onBlur={() => setRepsInput(String(reps))}
                    className="bay-input text-center font-mono-num font-bold text-xl"
                  />
                  <button
                    type="button"
                    onClick={() => updateReps(Math.min(100, reps + 1))}
                    className="bay-btn bay-btn-soft px-4 min-h-[48px]"
                    aria-label="Aumentar 1 repetição"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Live e1RM & Real-time PR Indicator */}
            {currentSlot.tipo !== 'aquecimento' && livePr.currentE1rm !== null && (
              <div
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold ${
                  livePr.isE1rmPr || livePr.isLoadPr
                    ? 'bg-[#FEF3C7] border-[#111318] text-[#78350F]'
                    : 'bg-[var(--surface-subtle)] border-[var(--line-soft)] text-[var(--muted-ink)]'
                }`}
              >
                <span className="font-mono-num">
                  e1RM estimado: {livePr.currentE1rm.toLocaleString('pt-BR')} kg
                </span>
                {(livePr.isE1rmPr || livePr.isLoadPr) && (
                  <span className="inline-flex items-center gap-1 text-[#B45309]">
                    <Trophy className="w-3.5 h-3.5" />
                    {livePr.isLoadPr ? 'PR de carga!' : 'Novo PR de e1RM!'}
                  </span>
                )}
              </div>
            )}

            {/* RIR Quick Tap */}
            {currentSlot.tipo !== 'aquecimento' && (
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-bold">
                  Repetições em reserva · Meta de {proximityTarget.rirMin === proximityTarget.rirMax
                    ? proximityTarget.rirMin : proximityTarget.rirMin + ' a ' + proximityTarget.rirMax}
                </legend>
                <div className="runner-rir-grid">
                  {[0, 1, 2, 3, 4, 5].map((val) => {
                    const active = rir === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={active}
                        data-selected={active || undefined}
                        onClick={() => setRir(val)}
                        className={`min-h-[48px] rounded-xl border-2 font-mono-num text-sm font-bold ${
                          active
                            ? 'option-selected text-white shadow-[0_2px_0_var(--ink)]'
                            : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                        }`}
                      >
                        {active && <span className="selection-cue" aria-hidden="true" />}
                        {val === 5 ? '5+' : val}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* C5: Grouped optional details (open by default for immediate access, collapsible) */}
            <details open className="runner-optional-details">
              <summary>Detalhes opcionais da série</summary>
              <div className="runner-optional-body">
                {/* Amplitude ROM */}
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold">Amplitude de movimento</legend>
                  <div className="rom-options">
                    {(
                      [
                        { id: 'completa', label: 'Completa' },
                        { id: 'parcial', label: 'Parcial' },
                        { id: 'comprometida', label: 'Comprometida' },
                      ] as const
                    ).map((opt) => {
                      const active = rom === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          data-selected={active || undefined}
                          onClick={() => setRom(opt.id)}
                          className={`min-h-[48px] rounded-xl border-2 text-sm font-bold ${
                            active
                              ? 'option-selected text-white'
                              : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                          }`}
                        >
                          {active && <span className="selection-cue" aria-hidden="true" />}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Muito Cansado toggle */}
                <label className="fatigue-toggle flex items-center justify-between gap-3 p-3 rounded-xl border-2 cursor-pointer">
                  <span className="text-sm font-bold">Senti muita fadiga nesta série</span>
                  <input
                    type="checkbox"
                    checked={fadigaAlta}
                    onChange={(e) => setFadigaAlta(e.target.checked)}
                    className="fatigue-checkbox"
                  />
                </label>

                {/* C6: 1-tap structured rating chips + explicit Limpar + independent free-text note */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold">Observação padrão</legend>
                  <div className="runner-rating-chips">
                    {Object.entries(setRatings).map(([value, label]) => {
                      const active = rating === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={active}
                          data-selected={active || undefined}
                          onClick={() => setRating(active ? null : (value as SetRating))}
                          className={`rounded-xl border-2 text-sm font-bold ${
                            active
                              ? 'option-selected text-white'
                              : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                          }`}
                        >
                          {active && <span className="selection-cue" aria-hidden="true" />}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[var(--muted-ink)]">A avaliação ajuda a sugerir a próxima carga.</p>
                    <button
                      type="button"
                      onClick={() => setRating(null)}
                      disabled={rating === null}
                      className="runner-clear-btn shrink-0"
                    >
                      Limpar
                    </button>
                  </div>
                </fieldset>

                <label className="block text-xs font-bold space-y-1.5">
                  <span>Observação personalizada</span>
                  <textarea
                    className="bay-input w-full font-normal"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Opcional, para histórico e revisão"
                  />
                </label>
              </div>
            </details>

            {/* C5: Direct Pain Access ALWAYS OUTSIDE optional details */}
            <div className="rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] overflow-hidden">
              <button
                type="button"
                aria-expanded={showPainPanel}
                onClick={() => setShowPainPanel((v) => !v)}
                className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-bold text-[var(--muted-ink)] min-h-[48px]"
              >
                <span>
                  Sentiu algum desconforto? (Opcional{dorScore !== null ? ` · Dor ${dorScore}/10` : ''})
                </span>
              </button>

              <Expand>{showPainPanel && (
                <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-[var(--line-soft)]">
                  <p className="text-xs text-[var(--muted-ink)]">
                    <strong className="text-[var(--ink)]">Baymax:</strong> “De 0 a 10, como está a sua
                    dor durante este exercício?”
                  </p>
                  <div className="grid grid-cols-6 gap-1">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        data-risk={n >= 5 ? 'high' : n >= 3 ? 'medium' : 'low'}
                        aria-pressed={dorScore === n}
                        onClick={() => setDorScore(dorScore === n ? null : n)}
                        className={`min-h-[40px] rounded-lg border text-xs font-mono-num font-bold ${
                          dorScore === n
                            ? n >= 5
                              ? 'bg-rose-600 text-white border-rose-800'
                              : n >= 3
                                ? 'bg-amber-400 text-[#111318] border-[#111318]'
                                : 'bg-emerald-500 text-white border-[#111318]'
                            : 'bg-slate-50 text-[#111318] border-slate-300'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[var(--muted-ink)]">Sinais de alerta</p>
                    <div className="flex flex-wrap gap-1.5">
                      {RED_FLAG_LABELS.map((rf) => {
                        const checked = redFlags.includes(rf.id);
                        return (
                          <button
                            key={rf.id}
                            type="button"
                            data-risk="high" data-independent aria-pressed={checked}
                            onClick={() => toggleRedFlag(rf.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                              checked
                                ? 'bg-rose-100 border-rose-500 text-rose-900'
                                : 'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            {rf.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}</Expand>
            </div>

            {/* Live Protocol Proximity Meter */}
            {currentSlot.tipo !== 'aquecimento' && (
              <div
                className={`p-3 rounded-xl border-2 border-[#111318] ${
                  liveProximity.status === 'na_mosca'
                    ? 'bg-[#D1FAE5] text-[#064E3B]'
                    : liveProximity.status === 'quase_la'
                      ? 'bg-[#FEF3C7] text-[#111318]'
                      : 'bg-[var(--tint)] text-[var(--ink)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <Target className="w-4 h-4" />
                    Proximidade da meta{' '}
                    {liveProximity.status === 'na_mosca'
                      ? 'Dentro da meta'
                      : liveProximity.status === 'quase_la'
                        ? 'Perto da meta'
                        : 'Fora da meta'}
                  </span>
                  <span className="font-mono-num text-sm font-bold">{liveProximity.score}%</span>
                </div>
                <p className="text-xs font-medium mt-1 opacity-90">
                  {liveProximity.details.map((detail) => detail.replace('Reps', 'Repetições').replace('RIR', 'Repetições em reserva')).join(' · ')}
                </p>
              </div>
            )}

            {/* C4: Sticky Save Bar */}
            <div className="runner-save-bar">
              <button type="submit" className="bay-btn bay-btn-primary w-full min-h-[52px] text-base">
                <Check className="w-5 h-5" />
                Salvar {currentSlot.label}
              </button>
            </div>
          </form>
        )}
      </div>
      {!ephemeral && activeWorkoutSession?.status === 'in_progress' && (
        <div className="space-y-3">
          <button
            type="button"
            className="bay-btn bay-btn-ink w-full"
            aria-expanded={phase === 'idle' ? undefined : confirmEnd}
            onClick={() => phase === 'idle' ? endExercise() : setConfirmEnd(!confirmEnd)}
          >
            <Check className="w-5 h-5" />
            Encerrar exercício
          </button>
          <Expand>{confirmEnd && (
            <div ref={confirmation} role="group" aria-label="Confirmar encerramento" tabIndex={-1} className="bay-card p-4 space-y-3">
              <p className="text-sm">
                Esta série ainda não foi salva. As séries já registradas serão mantidas.
              </p>
              {phase === 'logging' ? (
                <button type="submit" form={formId} value="finish" className="bay-btn bay-btn-primary w-full">
                  Salvar série e encerrar
                </button>
              ) : (
                <button type="button" className="bay-btn bay-btn-primary w-full"
                  onClick={() => { setConfirmEnd(false); void handleFinishSet(); }}>
                  Registrar esta série
                </button>
              )}
              <button type="button" className="bay-btn bay-btn-soft w-full" onClick={endExercise}>
                Encerrar sem registrar esta série
              </button>
              <button type="button" className="bay-btn w-full" onClick={() => setConfirmEnd(false)}>
                Cancelar
              </button>
            </div>
          )}</Expand>
        </div>
      )}
      {saveError && <p role="alert">Não foi possível salvar. Confira o armazenamento e tente novamente.</p>}
    </motion.fieldset>
  );
};

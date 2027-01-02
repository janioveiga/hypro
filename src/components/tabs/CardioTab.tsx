import { TimerNotice } from './TimerNotice';
import { RecordList, useRecordMotion } from '../RecordList';
import { useVisibleClock } from '../useVisibleClock';
import { timing, shift } from '@/components/movement';
import { CardioDistance, formatDistance, readDistance } from './CardioDistance';
import { DailyDateSelector, formatRoutineHeadingSuffix } from '@/components/DailyDateSelector';
import {Choice} from '@/components/Choice';
import { ActivityTimerRing } from './ActivityTimerRing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Timer,
} from 'lucide-react';
import { computeElapsedTimerSec } from '@/core/engine/metricsEngine';
import { resolveDailyPlan } from '@/core/engine/planResolver';
import type {
  ActiveTimerSnapshot,
  CardioImpact,
  CardioIntensity,
  CardioTrainingRelation,
} from '@/core/types/logs';
import { useShallow } from 'zustand/react/shallow';
import { TimerBusyError, useBayGymStore } from '@/state/useBayGymStore';

const CARDIO_META_STORAGE_KEY = 'baygym_active_cardio_meta';

type ActiveCardioMeta = NonNullable<ActiveTimerSnapshot['cardio_meta']>;

const RELATION_OPTIONS: Array<{ value: CardioTrainingRelation; label: string }> = [
  { value: 'separado_3h+', label: 'Pelo menos 3 horas de intervalo' },
  { value: 'pos', label: 'Depois do treino' },
  { value: 'antes', label: 'Antes do treino' },
  { value: 'descanso', label: 'Dia sem treino' },
];

const INTENSITY_OPTIONS: Array<{ value: CardioIntensity; label: string }> = [
  { value: 'Z2', label: 'Leve (zona 2)' },
  { value: 'moderada', label: 'Moderada' },
  { value: 'alta', label: 'Alta' },
];

const IMPACT_OPTIONS: Array<{ value: CardioImpact; label: string }> = [
  { value: 'baixo', label: 'Baixo' },
  { value: 'moderado', label: 'Moderado' },
  { value: 'alto', label: 'Alto' },
];

const ALTERNATIVE_MODALITIES = [
  'Bicicleta ergométrica',
  'Caminhada inclinada',
  'Elíptico',
  'Remo ergômetro',
  'Natação',
  'Corrida leve',
  'Pular corda',
];

function formatMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeIntensity(raw: string | undefined): CardioIntensity {
  const lower = (raw ?? '').toLowerCase();
  if (lower.includes('alta') || lower.includes('hiit') || lower.includes('z4') || lower.includes('z5')) {
    return 'alta';
  }
  if (lower.includes('moder')) {
    return 'moderada';
  }
  return 'Z2';
}

// Version 2.0 used a shared key. Only accept a legacy record for this exact timer.
function readLegacyMeta(timer: ActiveTimerSnapshot): ActiveCardioMeta | null {
  try {
    const raw = window.localStorage.getItem(CARDIO_META_STORAGE_KEY);
    if (!raw) return null;
    const meta = JSON.parse(raw);
    if (meta?.refId !== timer.ref_id) return null;
    const { isAlternativo, modalidade, intensidade, impacto, duracaoMetaMin, prolonging } = meta;
    return { isAlternativo, modalidade, intensidade, impacto, duracaoMetaMin, prolonging };
  } catch {
    return null;
  }
}

function getIsoDaysAgo(baseIso: string, daysAgo: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return dt.toISOString().slice(0, 10);
}

export const CardioTab: React.FC = () => {
  const recordMotion = useRecordMotion();
  const {
    todayIso,
    activePlan,
    resolvedDay,
    activeWorkoutSession,
    workoutSessions,
    activeTimer,
    allCardioLogs,
    startCardioTimer,
    toggleCardioTimerPause,
    prolongCardio,
    clearActiveTimer,
    saveCardioLog,
  } = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      activePlan: s.activePlan,
      resolvedDay: s.resolvedDay,
      activeWorkoutSession: s.activeWorkoutSession,
      workoutSessions: s.workoutSessions,
      activeTimer: s.activeTimer,
      allCardioLogs: s.allCardioLogs,
      startCardioTimer: s.startCardioTimer,
      toggleCardioTimerPause: s.toggleCardioTimerPause,
      prolongCardio: s.prolongCardio,
      clearActiveTimer: s.clearActiveTimer,
      saveCardioLog: s.saveCardioLog,
    }))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  useEffect(() => {
    setSelectedDate((prev) => (prev > todayIso ? todayIso : prev));
  }, [todayIso]);

  const isToday = selectedDate === todayIso;
  const headingSuffix = formatRoutineHeadingSuffix(selectedDate, todayIso);
  const dayResolved = useMemo(() => {
    if (activePlan && !isToday) return resolveDailyPlan(activePlan, selectedDate);
    return resolvedDay;
  }, [activePlan, isToday, selectedDate, resolvedDay]);
  const dayCardioLogs = useMemo(
    () => allCardioLogs.filter((c) => c.date.slice(0, 10) === selectedDate),
    [allCardioLogs, selectedDate]
  );

  const prescription =
    activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao ??
    dayResolved?.cardioPrescription;

  const prescribedModalities = prescription?.modalidades_sugeridas?.length
    ? prescription.modalidades_sugeridas
    : ['Bicicleta ergométrica', 'Caminhada inclinada'];

  const [selectedModality, setSelectedModality] = useState<string>(prescribedModalities[0]);
  const [entry, setEntry] = useState<'manual' | 'timer' | null>(null);
  const showAltForm = entry !== null;
  const manual = entry === 'manual' || (!isToday && entry !== null);
  const [entryError, setEntryError] = useState('');
  const [timerDistanceError, setTimerDistanceError] = useState('');
  const timerFormRef = useRef<HTMLFormElement | null>(null);
  const [isPrescribed, setIsPrescribed] = useState(false);
  const [manualMinutes, setManualMinutes] = useState('');
  const modalities = Array.from(new Set([...ALTERNATIVE_MODALITIES, ...prescribedModalities, ...(manual ? ['Outra'] : [])]));
  const [altModality, setAltModality] = useState<string>('Bicicleta ergométrica');
  const [altMinutes, setAltMinutes] = useState<number>(25);
  const [altIntensity, setAltIntensity] = useState<CardioIntensity>('Z2');
  const [altImpact, setAltImpact] = useState<CardioImpact>('baixo');

  // Auto-infer relation with the selected day's workout session timestamp
  const inferredRelation = useMemo<CardioTrainingRelation>(() => {
    const dayWorkout =
      activeWorkoutSession?.date.slice(0, 10) === selectedDate
        ? activeWorkoutSession
        : workoutSessions.find((ws) => ws.date.slice(0, 10) === selectedDate) ?? null;

    if (!dayWorkout) {
      return dayResolved?.tipoDia === 'treino' ? 'antes' : 'descanso';
    }
    if (!isToday) return 'pos';

    const nowMs = Date.now();
    const refIso = dayWorkout.finished_at ?? dayWorkout.started_at;
    const diffHours = (nowMs - Date.parse(refIso)) / 3_600_000;
    if (diffHours >= 3) return 'separado_3h+';
    if (diffHours >= 0) return 'pos';
    return 'antes';
  }, [activeWorkoutSession, workoutSessions, selectedDate, dayResolved?.tipoDia, isToday]);

  const [relation, setRelation] = useState<CardioTrainingRelation>(inferredRelation);
  useEffect(() => {
    setRelation(inferredRelation);
  }, [inferredRelation]);

  const activeMeta = useMemo(() => activeTimer?.kind === 'cardio'
    ? activeTimer.cardio_meta ?? readLegacyMeta(activeTimer)
    : null, [activeTimer]);
  const [saving, setSaving] = useState(false);

  const isCardioRunning = activeTimer?.kind === 'cardio';

  const clockTimer = isCardioRunning ? activeTimer : null;
  const now = useVisibleClock(clockTimer && !clockTimer.paused_at
    ? Date.parse(clockTimer.started_at) + (clockTimer.accumulated_paused_ms || 0) : null);
  const nowIso = new Date(now).toISOString();
  const timerMetrics = useMemo(() => {
    if (!isCardioRunning || !activeTimer) return null;
    return computeElapsedTimerSec(activeTimer, nowIso);
  }, [isCardioRunning, activeTimer, nowIso]);

  const targetReached = Boolean(timerMetrics && timerMetrics.remainingSec === 0);

  // Weekly progress (last 7 days inclusive)
  const weeklyStats = useMemo(() => {
    const weekStartIso = getIsoDaysAgo(todayIso, 6);
    const logs7d = allCardioLogs.filter((c) => {
      const d = c.date.slice(0, 10);
      return d >= weekStartIso && d <= todayIso;
    });
    const totalSec = logs7d.reduce(
      (acc, c) => acc + Math.max(0, c.duracao_real_seg) + Math.max(0, c.tempo_prolongado_seg),
      0
    );
    const totalMin = Math.round(totalSec / 60);
    const goalMin = Math.max(
      1,
      (prescription?.frequencia_semanal ?? 3) * (prescription?.duracao_sessao_min ?? 25)
    );
    const pct = Math.min(100, Math.round((totalMin / goalMin) * 100));
    return {
      sessionsCount: logs7d.length,
      totalMin,
      goalMin,
      pct,
    };
  }, [allCardioLogs, todayIso, prescription]);

  const [startError, setStartError] = useState('');
  const runTimer = async (minutes: number, meta: ActiveCardioMeta) => {
    if (saving || !isToday) return;
    const showError = meta.isAlternativo ? setEntryError : setStartError;
    showError('');
    setTimerDistanceError('');
    setSaving(true);
    try {
      await startCardioTimer(minutes, meta);
      if (meta.isAlternativo) setEntry(null);
    } catch (error) {
      showError(error instanceof TimerBusyError ? error.message :
        'Não foi possível iniciar o cardio. Confira o armazenamento e tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartPrescribed = async () => {
    const targetMin = prescription?.duracao_sessao_min ?? 25;
    await runTimer(targetMin, {
      isAlternativo: false,
      modalidade: selectedModality,
      intensidade: normalizeIntensity(prescription?.intensidade),
      impacto: prescription?.impacto ?? 'baixo',
      duracaoMetaMin: targetMin,
      prolonging: false,
    });
  };

  const handleStartAlternative = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || isCardioRunning) return;
    if (manual) {
      setEntryError('');
      try {
        const form = new FormData(e.currentTarget);
        const modalidade = altModality === 'Outra' ? String(form.get('other') ?? '').trim() : altModality;
        if (!modalidade) throw new Error('Informe a modalidade.');
        const minutes = Number(manualMinutes);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
          throw new Error('Informe a duração em minutos, entre 1 e 1.440.');
        }
        const distance = readDistance(form);
        const finishedMs = isToday ? Date.now() : Date.parse(`${selectedDate}T12:00:00.000Z`);
        const plan = isPrescribed ? prescription : null;
        setSaving(true);
        await saveCardioLog({
          date: selectedDate,
          origem_registro: 'manual',
          is_alternativo: !plan,
          modalidade,
          distancia_km: distance,
          intensidade: altIntensity,
          impacto: altImpact,
          relacao_treino: relation,
          duracao_meta_min: plan?.duracao_sessao_min ?? minutes,
          duracao_real_seg: minutes * 60,
          tempo_prolongado_seg: 0,
          // The manual entry has no observed start time. Anchor the duration to the entry time.
          started_at: new Date(finishedMs - minutes * 60_000).toISOString(),
          finished_at: new Date(finishedMs).toISOString(),
        });
        setEntry(null);
        setManualMinutes('');
      } catch (err) {
        setEntryError(err instanceof Error ? err.message : 'Não foi possível salvar o cardio.');
      } finally {
        setSaving(false);
      }
      return;
    }
    const safeMin = Math.max(5, Math.min(180, Math.round(altMinutes) || 20));
    await runTimer(safeMin, {
      isAlternativo: true,
      modalidade: altModality.trim() || 'Cardio alternativo',
      intensidade: altIntensity,
      impacto: altImpact,
      duracaoMetaMin: safeMin,
      prolonging: false,
    });
  };

  const currentMeta = (): ActiveCardioMeta => activeMeta ?? {
    isAlternativo: false,
    modalidade: selectedModality,
    intensidade: normalizeIntensity(prescription?.intensidade),
    impacto: prescription?.impacto ?? 'baixo',
    duracaoMetaMin: Math.round((activeTimer?.target_sec ?? 60) / 60),
    prolonging: false,
  };

  const handleEnableProlong = () => {
    if (activeTimer) void prolongCardio(activeTimer.ref_id, currentMeta());
  };

  const handleCompleteAndSave = async (formEl?: HTMLFormElement | null) => {
    if (!activeTimer || activeTimer.kind !== 'cardio') return;
    setTimerDistanceError('');
    let distance: number | null = null;
    try {
      const targetForm = formEl ?? timerFormRef.current;
      if (targetForm) {
        distance = readDistance(new FormData(targetForm));
      }
    } catch (err) {
      setTimerDistanceError(
        err instanceof Error ? err.message : 'Informe uma distância válida.'
      );
      return;
    }
    setSaving(true);
    try {
      const finishedIso = new Date().toISOString();
      const finalMetrics = computeElapsedTimerSec(activeTimer, finishedIso);
      const baseSec = Math.min(finalMetrics.elapsedSec, activeTimer.target_sec);
      const prolongedSec = Math.max(0, finalMetrics.elapsedSec - activeTimer.target_sec);
      const meta = currentMeta();

      await saveCardioLog({
        date: todayIso,
        origem_registro: 'cronometro',
        is_alternativo: meta.isAlternativo,
        modalidade: meta.modalidade,
        distancia_km: distance,
        intensidade: meta.intensidade,
        impacto: meta.impacto,
        relacao_treino: relation,
        duracao_meta_min: meta.duracaoMetaMin,
        duracao_real_seg: Math.max(1, baseSec),
        tempo_prolongado_seg: prolongedSec,
        started_at: activeTimer.started_at,
        finished_at: finishedIso,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardTimer = async () => {
    setTimerDistanceError('');
    await clearActiveTimer();
  };

  return (
    <div data-direct-selection className="cardio-screen pb-6" data-running={isCardioRunning} data-adding={showAltForm} data-plan={Boolean(prescription)}>
      {!isCardioRunning && (
        <DailyDateSelector
          selectedDate={selectedDate}
          todayIso={todayIso}
          onChange={(next) => {
            setSelectedDate(next);
            setEntryError('');
            if (next !== todayIso && entry === 'timer') setEntry('manual');
          }}
          contextLabel="data do cardio"
        />
      )}

      {/* Weekly Cardio Progress Card */}
      <section className="bay-card p-4 space-y-3" aria-label="Progresso semanal de cardio">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-lg">Meta semanal de cardio</h2>
          </div>
          <div className="text-right">
            <p className="font-mono-num font-bold text-lg text-[#111318]">
              {weeklyStats.totalMin} / {weeklyStats.goalMin} minutos
            </p>
            <p className="text-[11px] font-semibold text-[#525866]">
              {weeklyStats.sessionsCount}/{prescription?.frequencia_semanal ?? 3} sessões nos últimos 7 dias
            </p>
          </div>
        </div>

        <div className="w-full h-3.5 rounded-full border-2 border-[#111318] bg-[#F5F6FA] overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: weeklyStats.pct / 100 }}
            transition={timing('data')}
            className="h-full origin-left bg-[#FF6B00]"
          />
        </div>
      </section>

      {/* Active Timestamp-Safe Cardio Timer */}
      {isCardioRunning && activeTimer && timerMetrics && (
        <motion.section
          initial={{ opacity: 0, scale: shift() ? 0.98 : 1 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`bay-card p-4 space-y-3.5 ${
            targetReached ? 'bg-[#D1FAE5]' : 'bg-[#FFF7ED]'
          }`}
          aria-label="Cronômetro ativo de cardio"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="bay-pill bg-white text-[#111318]">
                <Timer className="w-3.5 h-3.5 text-[#FF6B00]" />
                {activeMeta?.isAlternativo ? 'Cardio extra' : 'Cardio do plano'}
              </span>
            </div>
            <span className="bay-pill bg-[#111318] text-white font-mono-num">
              Meta {Math.round(activeTimer.target_sec / 60)} minutos
            </span>
          </div>

          <ActivityTimerRing label={activeMeta?.modalidade ?? selectedModality} time={formatMmSs(timerMetrics.elapsedSec)} progress={timerMetrics.elapsedSec / activeTimer.target_sec} caption={activeTimer.paused_at ? 'Pausado' : targetReached ? 'Meta atingida' : `Restam ${formatMmSs(timerMetrics.remainingSec)} · previsão ${new Date(Date.now() + timerMetrics.remainingSec * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`} />

          {/* Completion prompt with explicit Prolongar */}
          {targetReached && !activeMeta?.prolonging && (
            <div className="p-3 rounded-xl bg-white border-2 border-[#111318] flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#064E3B]">
                Quer continuar?
              </p>
              <button
                type="button"
                onClick={handleEnableProlong}
                className="bay-btn bay-btn-soft text-xs px-3 min-h-[40px] shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Prolongar
              </button>
            </div>
          )}

          {/* Relation with Workout Pill Selector */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
              Quando foi em relação ao treino?
            </p>
            <div className="flex flex-wrap gap-2.5">
              {RELATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={relation === opt.value} onClick={() => setRelation(opt.value)}
                  className={`min-h-[38px] px-3 py-1 rounded-xl border-2 border-[#111318] text-xs font-bold ${
                    relation === opt.value
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-white text-[#111318]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <form
            ref={timerFormRef}
            onSubmit={(e) => {
              e.preventDefault();
              void handleCompleteAndSave(e.currentTarget);
            }}
            className="space-y-3"
          >
            <CardioDistance />
            {timerDistanceError && (
              <p role="alert" className="text-xs font-bold text-rose-700">
                {timerDistanceError}
              </p>
            )}

            {/* Timer Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void toggleCardioTimerPause()}
                className="bay-btn bay-btn-soft text-sm"
              >
                {activeTimer.paused_at ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Retomar
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4" />
                    Pausar
                  </>
                )}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="bay-btn bay-btn-primary text-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Salvando...' : 'Concluir e Salvar'}
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={() => void handleDiscardTimer()}
            className="w-full text-center text-xs font-bold text-[#525866] hover:text-[#E63946] py-1 bg-transparent border-0 cursor-pointer"
          >
            <Square className="w-3 h-3 inline mr-1" />
            Descartar cronômetro atual
          </button>
        </motion.section>
      )}

      {/* Prescribed Cardio Card (only live today) */}
      {!isCardioRunning && isToday && prescription && (
        <section className="bay-card p-4 space-y-3" aria-label="Cardio prescrito do protocolo">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`bay-pill ${
                    dayResolved?.cardioPrescribedToday
                      ? 'bg-[#D1FAE5] text-[#064E3B]'
                      : 'bg-[#EEF1F8] text-[#111318]'
                  }`}
                >
                  {dayResolved?.cardioPrescribedToday
                    ? 'Recomendado hoje'
                    : 'Opcional hoje'}
                </span>
                <span className="bay-pill bg-white text-[#111318]">
                  {INTENSITY_OPTIONS.find((option) => option.value === normalizeIntensity(prescription.intensidade))?.label}
                </span>
              </div>
              <h3 className="font-display font-bold text-lg mt-1.5">
                Cardio do plano · {prescription.duracao_sessao_min} minutos
              </h3>
            </div>
            <Flame className="w-6 h-6 text-[#FF6B00] shrink-0" />
          </div>

          <details className="text-xs text-[#525866]">
            <summary className="cursor-pointer font-semibold">Orientações do plano</summary>
            <p>Intensidade: {prescription.intensidade}</p>
            <p>Impacto {prescription.impacto}</p>
            <p>{prescription.relacao_treino}</p>
          </details>

          {/* Modality Selector */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
              Atividade
            </p>
            <div className="flex flex-wrap gap-2.5">
              {prescribedModalities.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  aria-pressed={selectedModality === mod} onClick={() => setSelectedModality(mod)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border-2 border-[#111318] text-xs font-bold ${
                    selectedModality === mod
                      ? 'bg-[#FF6B00] text-white'
                      : 'bg-white text-[#111318]'
                  }`}
                >
                  {mod}
                </button>
              ))}
            </div>
          </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleStartPrescribed()}
              className="bay-btn bay-btn-primary w-full text-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar cardio
            </button>
            {startError && <TimerNotice message={startError} clear={() => setStartError('')} />}
        </section>
      )}

      {/* Alternative Cardio Trigger & Form */}
      {!isCardioRunning && <section className="bay-card p-4 space-y-3" aria-label="Cardio alternativo">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base">
              {manual ? `Registrar cardio ${headingSuffix}` : !isToday ? `Registrar cardio ${headingSuffix}` : 'Cardio extra'}
            </h3>
          </div>
          {(isToday || showAltForm) && (
            <button
              type="button"
              disabled={saving}
              aria-expanded={showAltForm}
              onClick={() => {
                setEntryError('');
                if (!showAltForm && altModality === 'Outra') setAltModality(ALTERNATIVE_MODALITIES[0]);
                setEntry(showAltForm ? null : isToday ? 'timer' : 'manual');
              }}
              className="bay-btn bay-btn-soft text-xs px-3 shrink-0"
            >
              {showAltForm ? "Fechar" : "Adicionar cardio"}
            </button>
          )}
        </div>

        {!showAltForm && (
          <button type="button" className="bay-btn bay-btn-primary w-full text-sm"
            onClick={() => {
              setEntryError('');
              setIsPrescribed(false);
              setEntry('manual');
            }}>
            <CheckCircle2 size={18} /> Registrar sem cronômetro
          </button>
        )}

        <AnimatePresence>{showAltForm && (
          <motion.form initial={{height:shift()?0:'auto',opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:shift()?0:'auto',opacity:0}} onSubmit={handleStartAlternative} className="space-y-3 pt-2 border-t-2 border-[#111318]">
            {manual && prescription && (
              <div className="grid grid-cols-2 gap-2">
                {[false,true].map(planned => (
                  <button key={String(planned)} type="button" className="rounded-xl text-xs font-bold"
                    aria-pressed={planned === isPrescribed}
                    onClick={() => {
                      setIsPrescribed(planned);
                      if (planned) {
                        setAltModality(selectedModality);
                        setAltIntensity(normalizeIntensity(prescription.intensidade));
                        setAltImpact(prescription.impacto ?? 'baixo');
                      }
                    }}>
                    {planned ? 'Cardio do plano' : 'Cardio extra'}
                  </button>
                ))}
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="alt-cardio-modality" className="text-xs font-bold block">
                Modalidade
              </label>
              <Choice
                id="alt-cardio-modality"
                value={altModality}
                onChange={(e) => setAltModality(e.target.value)}
                className="bay-input text-sm"
              >
                {modalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Choice>
            </div>

            {manual && altModality === 'Outra' && (
              <label className="text-xs font-bold block">Outra modalidade
                <input name="other" required className="bay-input text-sm" />
              </label>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="alt-cardio-min" className="text-xs font-bold block">
                  {manual ? 'Duração em minutos' : 'Meta (minutos)'}
                </label>
                <input
                  id="alt-cardio-min"
                  type="number"
                  min={manual ? 1 : 5}
                  max={manual ? 1440 : 180}
                  required={manual}
                  value={manual ? manualMinutes : altMinutes}
                  onChange={(e) => manual ? setManualMinutes(e.target.value) : setAltMinutes(Number(e.target.value))}
                  className="bay-input text-sm font-mono-num"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="alt-cardio-intensity" className="text-xs font-bold block">
                  Intensidade
                </label>
                <Choice
                  id="alt-cardio-intensity"
                  value={altIntensity}
                  onChange={(e) => setAltIntensity(e.target.value as CardioIntensity)}
                  className="bay-input text-sm"
                >
                  {INTENSITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Choice>
              </div>
            </div>

            {manual && <>
              <CardioDistance />
              <label className="text-xs font-bold block">Quando foi em relação ao treino?
                <Choice value={relation} aria-label="Quando foi em relação ao treino?"
                  onChange={(e) => setRelation(e.target.value as CardioTrainingRelation)}>
                  {RELATION_OPTIONS.map(({value,label}) => <option value={value} key={value}>{label}</option>)}
                </Choice>
              </label>
            </>}
            <div className="space-y-1">
              <p className="text-xs font-bold">Impacto Articular</p>
              <div className="grid grid-cols-3 gap-2">
                {IMPACT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={altImpact === opt.value} onClick={() => setAltImpact(opt.value)}
                    className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold ${
                      altImpact === opt.value
                        ? 'bg-[#111318] text-white'
                        : 'bg-white text-[#111318]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {entryError && (manual ? <p role="alert">{entryError}</p> : <TimerNotice message={entryError} clear={() => setEntryError('')} />)}
            <button
              type="submit"
              disabled={saving || isCardioRunning}
              className="bay-btn bay-btn-ink w-full text-sm"
            >
              {manual ? <CheckCircle2 size={18}/> : <Play className="w-4 h-4 fill-current" />}
              {manual ? (saving ? 'Salvando…' : 'Salvar cardio') : 'Iniciar cardio extra'}
            </button>
          </motion.form>
        )}</AnimatePresence>
      </section>}

      {/* Selected Day's Completed Cardio Logs */}
      <section className="bay-card p-4 space-y-2.5" aria-label={`Cardios registrados ${headingSuffix}`}>
        <div className="flex items-center justify-between">
          <motion.h3 initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={timing('data')} className="font-display font-bold text-base">Cardio {headingSuffix}</motion.h3>
          <span className="text-xs font-mono-num font-bold text-[#525866]">
            {dayCardioLogs.length} {dayCardioLogs.length === 1 ? 'sessão' : 'sessões'}
          </span>
        </div>

        {dayCardioLogs.length === 0 ? (
          <p className="text-xs text-[#525866] py-2">
            {headingSuffix === 'de hoje'
              ? 'Nenhum cardio registrado hoje.'
              : headingSuffix === 'de ontem'
                ? 'Nenhum cardio registrado ontem.'
                : `Nenhum cardio registrado em ${headingSuffix.replace(/^de /, '')}.`}
          </p>
        ) : (
          <RecordList>
            {dayCardioLogs.map((log) => {
              const totalMin = Math.max(
                1,
                Math.round((log.duracao_real_seg + log.tempo_prolongado_seg) / 60)
              );
              const extraMin = Math.round(log.tempo_prolongado_seg / 60);
              return (
                <motion.div
                  {...recordMotion}
                  key={log.id}
                  className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-sm">{log.modalidade}</p>
                      {log.is_alternativo && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 border border-[#111318]">
                          Alternativo
                        </span>
                      )}
                    </div>
                    {log.distancia_km != null && <p className="text-xs">{formatDistance(log.distancia_km)}</p>}
                    <details className="text-[11px] text-[#525866] mt-0.5">
                      {log.origem_registro === 'manual' && <p>Registro manual</p>}
                      <summary className="cursor-pointer">Detalhes da sessão</summary>
                      <p>{INTENSITY_OPTIONS.find((option) => option.value === log.intensidade)?.label}</p>
                      <p>Impacto {log.impacto}</p>
                      <p>{RELATION_OPTIONS.find((option) => option.value === log.relacao_treino)?.label}</p>
                    </details>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="bay-pill bg-[#D1FAE5] text-[#064E3B] font-mono-num">
                      <Clock className="w-3 h-3" />
                      {totalMin} minutos
                    </span>
                    {extraMin > 0 && (
                      <p className="text-[10px] font-bold text-[#059669] mt-0.5">
                        <Sparkles className="w-3 h-3 inline mr-0.5" />+{extraMin} minutos
                      </p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </RecordList>
        )}
      </section>
    </div>
  );
};

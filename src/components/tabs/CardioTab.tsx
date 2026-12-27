import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  PlusCircle,
  Sparkles,
  Square,
  Timer,
} from 'lucide-react';
import { computeElapsedTimerSec } from '@/core/engine/metricsEngine';
import type {
  CardioImpact,
  CardioIntensity,
  CardioTrainingRelation,
} from '@/core/types/logs';
import { useBayGymStore } from '@/state/useBayGymStore';

const CARDIO_META_STORAGE_KEY = 'baygym_active_cardio_meta';

interface ActiveCardioMeta {
  refId: string;
  isAlternativo: boolean;
  modalidade: string;
  intensidade: CardioIntensity;
  impacto: CardioImpact;
  duracaoMetaMin: number;
  prolonging: boolean;
}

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

function readStoredCardioMeta(): ActiveCardioMeta | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CARDIO_META_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveCardioMeta;
  } catch {
    return null;
  }
}

function writeStoredCardioMeta(meta: ActiveCardioMeta | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!meta) {
      window.localStorage.removeItem(CARDIO_META_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CARDIO_META_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // ignore storage errors
  }
}

function getIsoDaysAgo(baseIso: string, daysAgo: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return dt.toISOString().slice(0, 10);
}

export const CardioTab: React.FC = () => {
  const {
    todayIso,
    activePlan,
    resolvedDay,
    activeWorkoutSession,
    workoutSessions,
    activeTimer,
    todayCardioLogs,
    allCardioLogs,
    startCardioTimer,
    toggleCardioTimerPause,
    clearActiveTimer,
    saveCardioLog,
  } = useBayGymStore();

  const prescription =
    activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao ??
    resolvedDay?.cardioPrescription;

  const prescribedModalities = prescription?.modalidades_sugeridas?.length
    ? prescription.modalidades_sugeridas
    : ['Bicicleta ergométrica', 'Caminhada inclinada'];

  const [selectedModality, setSelectedModality] = useState<string>(prescribedModalities[0]);
  const [showAltForm, setShowAltForm] = useState(false);
  const [altModality, setAltModality] = useState<string>('Bicicleta ergométrica');
  const [altMinutes, setAltMinutes] = useState<number>(25);
  const [altIntensity, setAltIntensity] = useState<CardioIntensity>('Z2');
  const [altImpact, setAltImpact] = useState<CardioImpact>('baixo');

  // Auto-infer relation with today's workout session timestamp
  const inferredRelation = useMemo<CardioTrainingRelation>(() => {
    const todayWorkout =
      activeWorkoutSession?.date.slice(0, 10) === todayIso
        ? activeWorkoutSession
        : workoutSessions.find((ws) => ws.date.slice(0, 10) === todayIso) ?? null;

    if (!todayWorkout) {
      return resolvedDay?.tipoDia === 'treino' ? 'antes' : 'descanso';
    }

    const nowMs = Date.now();
    const refIso = todayWorkout.finished_at ?? todayWorkout.started_at;
    const diffHours = (nowMs - Date.parse(refIso)) / 3_600_000;
    if (diffHours >= 3) return 'separado_3h+';
    if (diffHours >= 0) return 'pos';
    return 'antes';
  }, [activeWorkoutSession, workoutSessions, todayIso, resolvedDay?.tipoDia]);

  const [relation, setRelation] = useState<CardioTrainingRelation>(inferredRelation);
  useEffect(() => {
    setRelation(inferredRelation);
  }, [inferredRelation]);

  const [activeMeta, setActiveMeta] = useState<ActiveCardioMeta | null>(() => readStoredCardioMeta());
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());
  const [saving, setSaving] = useState(false);

  const isCardioRunning = activeTimer?.kind === 'cardio';

  useEffect(() => {
    if (!isCardioRunning) return;
    const id = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 500);
    return () => window.clearInterval(id);
  }, [isCardioRunning]);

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

  const handleStartPrescribed = async () => {
    const targetMin = prescription?.duracao_sessao_min ?? 25;
    const timer = await startCardioTimer(targetMin);
    const meta: ActiveCardioMeta = {
      refId: timer.ref_id,
      isAlternativo: false,
      modalidade: selectedModality,
      intensidade: normalizeIntensity(prescription?.intensidade),
      impacto: prescription?.impacto ?? 'baixo',
      duracaoMetaMin: targetMin,
      prolonging: false,
    };
    setActiveMeta(meta);
    writeStoredCardioMeta(meta);
    setNowIso(new Date().toISOString());
  };

  const handleStartAlternative = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeMin = Math.max(5, Math.min(180, Math.round(altMinutes) || 20));
    const timer = await startCardioTimer(safeMin);
    const meta: ActiveCardioMeta = {
      refId: timer.ref_id,
      isAlternativo: true,
      modalidade: altModality.trim() || 'Cardio alternativo',
      intensidade: altIntensity,
      impacto: altImpact,
      duracaoMetaMin: safeMin,
      prolonging: false,
    };
    setActiveMeta(meta);
    writeStoredCardioMeta(meta);
    setShowAltForm(false);
    setNowIso(new Date().toISOString());
  };

  const handleEnableProlong = () => {
    if (!activeMeta) return;
    const updated: ActiveCardioMeta = { ...activeMeta, prolonging: true };
    setActiveMeta(updated);
    writeStoredCardioMeta(updated);
  };

  const handleCompleteAndSave = async () => {
    if (!activeTimer || activeTimer.kind !== 'cardio') return;
    setSaving(true);
    try {
      const finishedIso = new Date().toISOString();
      const finalMetrics = computeElapsedTimerSec(activeTimer, finishedIso);
      const baseSec = Math.min(finalMetrics.elapsedSec, activeTimer.target_sec);
      const prolongedSec = Math.max(0, finalMetrics.elapsedSec - activeTimer.target_sec);
      const meta = activeMeta ?? {
        refId: activeTimer.ref_id,
        isAlternativo: false,
        modalidade: selectedModality,
        intensidade: normalizeIntensity(prescription?.intensidade),
        impacto: prescription?.impacto ?? 'baixo',
        duracaoMetaMin: Math.round(activeTimer.target_sec / 60),
        prolonging: prolongedSec > 0,
      };

      await saveCardioLog({
        date: todayIso,
        is_alternativo: meta.isAlternativo,
        modalidade: meta.modalidade,
        intensidade: meta.intensidade,
        impacto: meta.impacto,
        relacao_treino: relation,
        duracao_meta_min: meta.duracaoMetaMin,
        duracao_real_seg: Math.max(1, baseSec),
        tempo_prolongado_seg: prolongedSec,
        started_at: activeTimer.started_at,
        finished_at: finishedIso,
      });

      setActiveMeta(null);
      writeStoredCardioMeta(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardTimer = async () => {
    await clearActiveTimer();
    setActiveMeta(null);
    writeStoredCardioMeta(null);
  };

  return (
    <div className="space-y-4 pb-6">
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
            initial={{ width: 0 }}
            animate={{ width: `${weeklyStats.pct}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            className="h-full bg-[#FF6B00]"
          />
        </div>
      </section>

      {/* Active Timestamp-Safe Cardio Timer */}
      {isCardioRunning && activeTimer && timerMetrics && (
        <motion.section
          initial={{ opacity: 0, scale: 0.97 }}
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
              <h3 className="font-display font-bold text-base mt-1">
                {activeMeta?.modalidade ?? selectedModality}
              </h3>
            </div>
            <span className="bay-pill bg-[#111318] text-white font-mono-num">
              Meta {Math.round(activeTimer.target_sec / 60)} minutos
            </span>
          </div>

          {/* Big Digital Readout */}
          <div className="rounded-2xl bg-white border-2 border-[#111318] p-4 text-center space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
              {activeTimer.paused_at
                ? 'Pausado'
                : targetReached
                  ? 'Meta atingida! 🎉'
                  : 'Tempo de atividade'}
            </p>
            <p className="font-mono-num font-bold text-4xl tracking-tight text-[#111318]">
              {formatMmSs(timerMetrics.elapsedSec)}
            </p>
            {targetReached ? (
              <p className="text-xs font-bold text-[#065F46]">
                Tempo extra +{formatMmSs(timerMetrics.exceededSec)}
              </p>
            ) : (
              <p className="text-xs font-semibold text-[#525866]">
                Restante para a meta: {formatMmSs(timerMetrics.remainingSec)}
              </p>
            )}
          </div>

          {/* Completion prompt with explicit Prolongar (+) */}
          {targetReached && !activeMeta?.prolonging && (
            <div className="p-3 rounded-xl bg-white border-2 border-[#111318] flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#064E3B]">
                Meta concluída! Deseja prolongar o cardio?
              </p>
              <button
                type="button"
                onClick={handleEnableProlong}
                className="bay-btn bay-btn-soft text-xs px-3 min-h-[40px] shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Prolongar (+)
              </button>
            </div>
          )}

          {/* Relation with Workout Pill Selector */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#525866]">
              Quando foi em relação ao treino?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RELATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRelation(opt.value)}
                  className={`min-h-[38px] px-3 py-1 rounded-xl border-2 border-[#111318] text-xs font-bold ${
                    relation === opt.value
                      ? 'bg-[#111318] text-white'
                      : 'bg-white text-[#111318]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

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
              type="button"
              disabled={saving}
              onClick={() => void handleCompleteAndSave()}
              className="bay-btn bay-btn-primary text-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Salvando...' : 'Concluir e Salvar'}
            </button>
          </div>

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

      {/* Prescribed Cardio Card */}
      {prescription && (
        <section className="bay-card p-4 space-y-3" aria-label="Cardio prescrito do protocolo">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`bay-pill ${
                    resolvedDay?.cardioPrescribedToday
                      ? 'bg-[#D1FAE5] text-[#064E3B]'
                      : 'bg-[#EEF1F8] text-[#111318]'
                  }`}
                >
                  {resolvedDay?.cardioPrescribedToday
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
            <div className="flex flex-wrap gap-1.5">
              {prescribedModalities.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setSelectedModality(mod)}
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

          {!isCardioRunning && (
            <button
              type="button"
              onClick={() => void handleStartPrescribed()}
              className="bay-btn bay-btn-primary w-full text-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar cardio ({prescription.duracao_sessao_min} min)
            </button>
          )}
        </section>
      )}

      {/* Alternative Cardio Trigger & Form */}
      <section className="bay-card p-4 space-y-3" aria-label="Cardio alternativo">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base">Cardio extra</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAltForm((v) => !v)}
            className="bay-btn bay-btn-soft text-xs px-3 shrink-0"
          >
            <PlusCircle className="w-4 h-4 text-[#FF6B00]" />
            Adicionar cardio
          </button>
        </div>

        {showAltForm && (
          <form onSubmit={handleStartAlternative} className="space-y-3 pt-2 border-t-2 border-[#111318]">
            <div className="space-y-1">
              <label htmlFor="alt-cardio-modality" className="text-xs font-bold block">
                Modalidade
              </label>
              <select
                id="alt-cardio-modality"
                value={altModality}
                onChange={(e) => setAltModality(e.target.value)}
                className="bay-input text-sm"
              >
                {ALTERNATIVE_MODALITIES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="alt-cardio-min" className="text-xs font-bold block">
                  Meta (minutos)
                </label>
                <input
                  id="alt-cardio-min"
                  type="number"
                  min={5}
                  max={180}
                  value={altMinutes}
                  onChange={(e) => setAltMinutes(Number(e.target.value))}
                  className="bay-input text-sm font-mono-num"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="alt-cardio-intensity" className="text-xs font-bold block">
                  Intensidade
                </label>
                <select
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
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold">Impacto Articular</p>
              <div className="grid grid-cols-3 gap-2">
                {IMPACT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAltImpact(opt.value)}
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

            <button
              type="submit"
              disabled={isCardioRunning}
              className="bay-btn bay-btn-ink w-full text-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar cardio extra
            </button>
          </form>
        )}
      </section>

      {/* Today's Completed Cardio Logs */}
      <section className="bay-card p-4 space-y-2.5" aria-label="Cardios registrados hoje">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Cardio de hoje</h3>
          <span className="text-xs font-mono-num font-bold text-[#525866]">
            {todayCardioLogs.length} {todayCardioLogs.length === 1 ? 'sessão' : 'sessões'}
          </span>
        </div>

        {todayCardioLogs.length === 0 ? (
          <p className="text-xs text-[#525866] py-2">
            Nenhum cardio registrado hoje.
          </p>
        ) : (
          <div className="space-y-2">
            {todayCardioLogs.map((log) => {
              const totalMin = Math.max(
                1,
                Math.round((log.duracao_real_seg + log.tempo_prolongado_seg) / 60)
              );
              const extraMin = Math.round(log.tempo_prolongado_seg / 60);
              return (
                <div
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
                    <details className="text-[11px] text-[#525866] mt-0.5">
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
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

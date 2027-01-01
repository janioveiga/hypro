import { useSavedNotice } from '../useSavedNotice';
import {
  DailyDateSelector,
  formatRoutineHeadingSuffix,
  shiftIsoDays,
} from '../DailyDateSelector';
import { timing } from '@/components/movement';
import {Expand} from '@/components/Expand';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  Ban,
  CalendarDays,
  Check,
  Pill,
  RotateCcw,
  Scale,
  Shield,
} from 'lucide-react';
import { BAYGYM_BADGES, getArmorTierForLevel } from '@/components/avatar/BayGymAvatars';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import { computeLevelFromXp } from '@/core/engine/gamificationEngine';
import type { ExceptionType } from '@/core/types/logs';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

const FATIGUE_ANCHORS: Array<{
  score: 1 | 2 | 3 | 4 | 5;
  title: string;
  desc: string;
}> = [
  {
    score: 1,
    title: 'Energia máxima',
    desc: 'Recuperei toda a energia',
  },
  {
    score: 2,
    title: 'Disposto / normal',
    desc: 'Rotina tranquila, boa disposição',
  },
  {
    score: 3,
    title: 'Cansaço moderado',
    desc: 'Controlável durante a sessão',
  },
  {
    score: 4,
    title: 'Fadiga alta',
    desc: 'Corpo pesado / recuperação lenta',
  },
  {
    score: 5,
    title: 'Exaustão severa',
    desc: 'Sinal forte de sobrecarga',
  },
];

const EXCEPTION_OPTIONS: Array<{ value: ExceptionType; label: string }> = [
  { value: 'nenhuma', label: 'Nenhuma' },
  { value: 'doenca', label: 'Doença' },
  { value: 'viagem', label: 'Viagem' },
  { value: 'semana_atipica', label: 'Semana atípica' },
  { value: 'outra', label: 'Outra' },
];

function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = toIso.slice(0, 10).split('-').map(Number);
  const ms1 = Date.UTC(y1 || 2026, (m1 || 1) - 1, d1 || 1);
  const ms2 = Date.UTC(y2 || 2026, (m2 || 1) - 1, d2 || 1);
  return Math.floor((ms2 - ms1) / 86_400_000);
}

export const SelfAssessmentTab: React.FC = () => {
  const {
    todayIso,
    userProfile,
    activePlan,
    recentCheckins,
    workoutSessions,
    exerciseExecutions,
    setLogs,
    allCardioLogs,
    allMealLogs,
    allHydrationLogs,
    recentSleepLogs,
    gamification,
    disabledExercises,
    saveDailyCheckin,
    toggleExerciseDisabled,
  } = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      userProfile: s.userProfile,
      activePlan: s.activePlan,
      recentCheckins: s.recentCheckins,
      workoutSessions: s.workoutSessions,
      exerciseExecutions: s.exerciseExecutions,
      setLogs: s.setLogs,
      allCardioLogs: s.allCardioLogs,
      allMealLogs: s.allMealLogs,
      allHydrationLogs: s.allHydrationLogs,
      recentSleepLogs: s.recentSleepLogs,
      gamification: s.gamification,
      disabledExercises: s.disabledExercises,
      saveDailyCheckin: s.saveDailyCheckin,
      toggleExerciseDisabled: s.toggleExerciseDisabled,
    }))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  useEffect(() => {
    setSelectedDate((prev) => (prev > todayIso ? todayIso : prev));
  }, [todayIso]);

  const selectedCheckin = useMemo(
    () => recentCheckins.find((c) => c.date.slice(0, 10) === selectedDate) ?? null,
    [recentCheckins, selectedDate]
  );
  const isToday = selectedDate === todayIso;
  const headingSuffix = formatRoutineHeadingSuffix(selectedDate, todayIso);

  const [fatigue, setFatigue] = useState<1 | 2 | 3 | 4 | 5 | null>(
    selectedCheckin?.fadiga_1_5 ?? null
  );
  const [exceptionType, setExceptionType] = useState<ExceptionType>(
    selectedCheckin?.nota_excecao_tipo ?? 'nenhuma'
  );
  const [exceptionText, setExceptionText] = useState<string>(
    selectedCheckin?.nota_excecao_texto ?? ''
  );
  const [creatineTaken, setCreatineTaken] = useState<boolean>(
    Boolean(selectedCheckin?.creatina_tomada)
  );
  const [showOptionalBody, setShowOptionalBody] = useState<boolean>(
    selectedCheckin?.peso_jejum_kg != null || selectedCheckin?.cintura_cm != null
  );
  const [weightKg, setWeightKg] = useState<string>(
    selectedCheckin?.peso_jejum_kg !== null && selectedCheckin?.peso_jejum_kg !== undefined
      ? String(selectedCheckin.peso_jejum_kg)
      : ''
  );
  const [waistCm, setWaistCm] = useState<string>(
    selectedCheckin?.cintura_cm !== null && selectedCheckin?.cintura_cm !== undefined
      ? String(selectedCheckin.cintura_cm)
      : ''
  );
  const [savedNotice, showSavedNotice] = useSavedNotice();

  // Timeline state
  const [showTimeline, setShowTimeline] = useState(true);
  const [timelineDays, setTimelineDays] = useState<14 | 30>(14);

  useEffect(() => {
    if (selectedCheckin) {
      setFatigue(selectedCheckin.fadiga_1_5);
      setExceptionType(selectedCheckin.nota_excecao_tipo);
      setExceptionText(selectedCheckin.nota_excecao_texto ?? '');
      setCreatineTaken(Boolean(selectedCheckin.creatina_tomada));
      setWeightKg(selectedCheckin.peso_jejum_kg !== null ? String(selectedCheckin.peso_jejum_kg) : '');
      setWaistCm(selectedCheckin.cintura_cm !== null ? String(selectedCheckin.cintura_cm) : '');
      setShowOptionalBody(
        selectedCheckin.peso_jejum_kg != null || selectedCheckin.cintura_cm != null
      );
    } else {
      setFatigue(null);
      setExceptionType('nenhuma');
      setExceptionText('');
      setCreatineTaken(false);
      setWeightKg('');
      setWaistCm('');
      setShowOptionalBody(false);
    }
  }, [selectedDate, selectedCheckin]);

  const creatineStart =
    userProfile?.data_inicio_creatina ?? activePlan?.estado_controle.data_inicio_creatina ?? null;
  const creatineDaysElapsed = useMemo(() => {
    if (!creatineStart) return null;
    const diff = daysBetweenIso(creatineStart, selectedDate) + 1;
    return diff >= 1 ? diff : null;
  }, [creatineStart, selectedDate]);

  const handleSaveCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeight = weightKg.trim() !== '' ? Number(weightKg) : null;
    const parsedWaist = waistCm.trim() !== '' ? Number(waistCm) : null;

    await saveDailyCheckin(
      {
        fadiga_1_5: fatigue,
        nota_excecao_tipo: exceptionType,
        nota_excecao_texto: exceptionText.trim() || null,
        creatina_tomada: userProfile?.usa_creatina ? creatineTaken : null,
        peso_jejum_kg: parsedWeight !== null && Number.isFinite(parsedWeight) ? parsedWeight : null,
        cintura_cm: parsedWaist !== null && Number.isFinite(parsedWaist) ? parsedWaist : null,
      },
      selectedDate
    );
    showSavedNotice();
  };

  // Build 14–30 day unified 6-pillar timeline with explicit Missing Data & Protocol Deviations
  const timelineRows = useMemo(() => {
    const execsBySession = new Map<string, typeof exerciseExecutions>();
    for (const ex of exerciseExecutions) {
      const arr = execsBySession.get(ex.session_id) ?? [];
      arr.push(ex);
      execsBySession.set(ex.session_id, arr);
    }

    const setsByExec = new Map<string, typeof setLogs>();
    for (const s of setLogs) {
      const arr = setsByExec.get(s.exercise_execution_id) ?? [];
      arr.push(s);
      setsByExec.set(s.exercise_execution_id, arr);
    }

    const workoutsByDate = new Map<string, typeof workoutSessions>();
    for (const ws of workoutSessions) {
      const key = ws.date.slice(0, 10);
      const arr = workoutsByDate.get(key) ?? [];
      arr.push(ws);
      workoutsByDate.set(key, arr);
    }

    const cardioByDate = new Map<string, number>();
    for (const c of allCardioLogs) {
      const key = c.date.slice(0, 10);
      const mins = Math.round((c.duracao_real_seg + c.tempo_prolongado_seg) / 60);
      cardioByDate.set(key, (cardioByDate.get(key) ?? 0) + Math.max(1, mins));
    }

    const mealsByDate = new Map<string, { count: number; kcal: number }>();
    for (const m of allMealLogs) {
      const key = m.date.slice(0, 10);
      const cur = mealsByDate.get(key) ?? { count: 0, kcal: 0 };
      cur.count += 1;
      cur.kcal += m.calorias_kcal;
      mealsByDate.set(key, cur);
    }

    const waterByDate = new Map<string, number>();
    for (const h of allHydrationLogs) {
      const key = h.date.slice(0, 10);
      waterByDate.set(key, (waterByDate.get(key) ?? 0) + h.agua_ml);
    }

    const sleepByDate = new Map(recentSleepLogs.map((s) => [s.date.slice(0, 10), s]));
    const checkinByDate = new Map(recentCheckins.map((c) => [c.date.slice(0, 10), c]));

    return Array.from({ length: timelineDays }, (_, idx) => {
      const date = shiftIsoDays(todayIso, -idx);
      const dayWorkouts = workoutsByDate.get(date) ?? [];
      const deviations: string[] = [];

      for (const ws of dayWorkouts) {
        const execs = execsBySession.get(ws.id) ?? [];
        for (const ex of execs) {
          if (ex.concluido_direto) deviations.push('Concluído direto');
          if (ex.substituted_exercicio_id) deviations.push('Troca pontual');
          if (ex.ordem_executada !== ex.ordem_prescrita) deviations.push('Reordenado');
          const sets = setsByExec.get(ex.id) ?? [];
          if (sets.some((s) => s.status_serie === 'pulada')) deviations.push('Série pulada');
          if (sets.some((s) => s.status_serie === 'extra')) deviations.push('Série extra');
        }
      }

      const uniqueDeviations = Array.from(new Set(deviations));
      const cardioMin = cardioByDate.get(date) ?? null;
      const mealSummary = mealsByDate.get(date) ?? null;
      const waterMl = waterByDate.get(date) ?? null;
      const sleep = sleepByDate.get(date) ?? null;
      const checkin = checkinByDate.get(date) ?? null;

      return {
        date,
        workoutDone: dayWorkouts.length > 0,
        workoutLabel:
          dayWorkouts.length > 0
            ? dayWorkouts.some((w) => w.status === 'completed')
              ? 'Concluído'
              : 'Em andamento'
            : null,
        deviations: uniqueDeviations,
        cardioMin,
        mealSummary,
        waterMl,
        sleep,
        checkin,
      };
    });
  }, [
    timelineDays,
    todayIso,
    workoutSessions,
    exerciseExecutions,
    setLogs,
    allCardioLogs,
    allMealLogs,
    allHydrationLogs,
    recentSleepLogs,
    recentCheckins,
  ]);

  const levelInfo = computeLevelFromXp(gamification.total_xp);
  const armorTier = getArmorTierForLevel(levelInfo.level);
  const unlockedSet = new Set(gamification.badges);

  return (
    <div className="space-y-4 pb-6">
      <DailyDateSelector
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={setSelectedDate}
        contextLabel="data da autoavaliação"
      />

      {/* Daily Self-Assessment Form */}
      <section className="bay-card p-4 space-y-4" aria-label="Autoavaliação diária">
        <h2 className="font-display font-bold text-lg">Autoavaliação {headingSuffix}</h2>

        <form onSubmit={handleSaveCheckin} className="space-y-4">
          {/* Fatigue 1-5 with fixed behavioral anchors */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#525866]">
              Como está seu cansaço?
            </p>
            <div className="space-y-1.5">
              {FATIGUE_ANCHORS.map((item) => {
                const selected = fatigue === item.score;
                return (
                  <button
                    key={item.score}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFatigue(item.score)}
                    className={`w-full min-h-[48px] px-3 py-2 rounded-xl border-2 border-[#111318] flex items-center justify-between gap-2 text-left transition-all ${
                      selected ? 'shadow-[0_3px_0_#111318] -translate-y-0.5' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="score-mark flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solid)] text-sm font-bold text-white">{item.score}</span>
                      <div>
                        <p className="text-xs font-bold text-[#111318]">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#525866]">{item.desc}</p>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#111318] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Creatine Daily Check Pill Toggle */}
          {userProfile?.usa_creatina && <div className="p-3.5 rounded-2xl bg-[#F5F6FA] border-2 border-[#111318] space-y-2">
            <button
              type="button"
              role="switch"
              aria-checked={creatineTaken}
              onClick={() => setCreatineTaken((v) => !v)}
              className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-xl border-2 border-[#111318] flex items-center justify-between gap-2 font-display font-bold text-sm transition-all ${
                creatineTaken
                  ? 'bg-[#10B981] text-white shadow-[0_3px_0_#111318]'
                  : 'bg-white text-[#111318]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Pill className="w-4 h-4" />
                {isToday ? 'Tomei creatina hoje' : 'Tomei creatina neste dia'}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/90 text-[#111318] border border-[#111318]">
                {creatineTaken ? 'Sim ✓' : 'Ainda não'}
              </span>
            </button>

            {creatineDaysElapsed !== null && (
              <details className="text-xs text-[#525866]">
                <summary className="cursor-pointer font-semibold">Sobre a creatina</summary>
                <p>
                  {creatineDaysElapsed <= 28
                    ? `Dia ${creatineDaysElapsed} de 28. Nas primeiras semanas, a retenção de água pode aumentar seu peso.`
                    : `Faz ${creatineDaysElapsed} dias desde o início do uso.`}
                </p>
              </details>
            )}
          </div>

          }

          {/* Structured Exception Tag + Note */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#525866]">
              Algo saiu da rotina?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EXCEPTION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={exceptionType === opt.value}
                  onClick={() => setExceptionType(opt.value)}
                  className={`min-h-[40px] px-3 py-1 rounded-xl border-2 border-[#111318] text-xs font-bold ${
                    exceptionType === opt.value
                      ? 'bg-[#111318] text-white'
                      : 'bg-white text-[#111318]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {exceptionType !== 'nenhuma' && (
              <div>
                <label htmlFor="exception-note-text" className="visually-hidden">
                  O que saiu da rotina?
                </label>
                <input
                  id="exception-note-text"
                  type="text"
                  value={exceptionText}
                  onChange={(e) => setExceptionText(e.target.value)}
                  placeholder="Contexto breve (ex: gripe leve, viagem a trabalho)"
                  className="bay-input text-sm"
                />
              </div>
            )}
          </div>

          {/* Optional Weight & Waist Collapsible */}
          <div className="rounded-2xl border-2 border-dashed border-[#111318] bg-[#F5F6FA] p-3 space-y-2.5">
            <button
              type="button"
              aria-expanded={showOptionalBody}
              onClick={() => setShowOptionalBody((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left bg-transparent border-0 p-0 cursor-pointer min-h-[44px]"
            >
              <div className="flex items-start gap-2">
                <Scale className="w-4 h-4 text-[#525866] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-[#111318]">
                    Peso em jejum e cintura (opcional)
                  </p>
                </div>
              </div>
            </button>

            <Expand>{showOptionalBody && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <p className="col-span-2 text-xs text-[#525866]">
                  Com poucos registros de peso, a revisão mantém a meta de calorias.
                </p>
                <div className="space-y-1">
                  <label htmlFor="checkin-weight" className="text-xs font-bold block">
                    Peso em jejum em quilos
                  </label>
                  <input
                    id="checkin-weight"
                    type="number"
                    step="any"
                    min={30}
                    max={250}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Ex: 76.4"
                    className="bay-input text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="checkin-waist" className="text-xs font-bold block">
                    Cintura em centímetros
                  </label>
                  <input
                    id="checkin-waist"
                    type="number"
                    step="any"
                    min={45}
                    max={180}
                    value={waistCm}
                    onChange={(e) => setWaistCm(e.target.value)}
                    placeholder="Ex: 82.0"
                    className="bay-input text-sm font-mono-num"
                  />
                </div>
              </div>
            )}</Expand>
          </div>

          <button type="submit" className="bay-btn bay-btn-primary w-full text-sm">
            <Check className="w-4 h-4" />
            Salvar autoavaliação
          </button>

          {savedNotice && (
            <p className="text-center text-xs font-bold text-[#059669]">
              Autoavaliação salva.
            </p>
          )}
        </form>
      </section>

      {/* Complete History & Missing Data Timeline (14–30 days) */}
      <section className="bay-card p-4 space-y-3" aria-label="Histórico completo e dados não preenchidos">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showTimeline}
            onClick={() => setShowTimeline((v) => !v)}
            className="flex items-center gap-2 bg-transparent border-0 p-0 cursor-pointer text-left min-h-[44px]"
          >
            <CalendarDays className="w-4 h-4 text-[#E63946]" />
            <div>
              <h3 className="font-display font-bold text-base leading-tight">
                Histórico diário
              </h3>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {([14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={timelineDays === days}
                onClick={() => setTimelineDays(days)}
                className={`min-h-[36px] px-2.5 rounded-lg border-2 border-[#111318] text-xs font-bold ${
                  timelineDays === days ? 'bg-[#111318] text-white' : 'bg-white text-[#111318]'
                }`}
              >
                {days} dias
              </button>
            ))}
          </div>
        </div>

        <Expand>{showTimeline && (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {timelineRows.map((row) => (
              <div
                key={row.date}
                className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#111318]">
                    {row.date === todayIso ? `${row.date} (Hoje)` : row.date}
                  </span>
                  {row.deviations.length > 0 && (
                    <div className="flex flex-wrap gap-1 justify-end">
                      {row.deviations.map((dev) => (
                        <span
                          key={dev}
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 border border-amber-400 text-amber-950"
                        >
                          {dev}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.workoutDone
                        ? 'bg-[#D1FAE5] border-[#111318] text-[#064E3B] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Treino: {row.workoutLabel ?? 'Não preenchido'}
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.cardioMin !== null
                        ? 'bg-[#FFEDD5] border-[#111318] text-[#7C2D12] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Cardio: {row.cardioMin !== null ? `${row.cardioMin} min` : 'Não preenchido'}
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.mealSummary
                        ? 'bg-[#D1FAE5] border-[#111318] text-[#064E3B] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Alimentação:{' '}
                    {row.mealSummary
                      ? `${Math.round(row.mealSummary.kcal)} kcal`
                      : 'Não preenchido'}
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.waterMl !== null
                        ? 'bg-[#E0F2FE] border-[#111318] text-[#0C4A6E] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Água: {row.waterMl !== null ? `${row.waterMl} ml` : 'Não preenchido'}
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.sleep
                        ? 'bg-[#E0E7FF] border-[#111318] text-[#312E81] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Sono:{' '}
                    {row.sleep
                      ? `${row.sleep.horas_sono}h (Q${row.sleep.qualidade_sono})`
                      : 'Não preenchido'}
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg border ${
                      row.checkin && row.checkin.fadiga_1_5 !== null
                        ? 'bg-[#FEF3C7] border-[#111318] text-[#78350F] font-bold'
                        : 'bg-white border-dashed border-slate-400 text-slate-500'
                    }`}
                  >
                    Check-in:{' '}
                    {row.checkin && row.checkin.fadiga_1_5 !== null
                      ? `Fadiga ${row.checkin.fadiga_1_5}/5`
                      : 'Não preenchido'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}</Expand>
      </section>

      {/* Operação Big Hero — Armor Tier & Badges */}
      <section className="bay-card p-4 space-y-3" aria-label="Armadura e conquistas Operação Big Hero">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="bay-pill bg-[#FFE4E6] text-[#9F1239]">
              <Shield className="w-3.5 h-3.5" />
              Operação Big Hero
            </span>
            <h3 className="font-display font-bold text-base mt-1.5">
              {armorTier.name} · Nível {levelInfo.level}
            </h3>
            <p className="text-xs text-[#525866]">{armorTier.subtitle}</p>
          </div>
          <div className="text-right font-mono-num">
            <p className="font-bold text-base">{gamification.total_xp} pontos de experiência</p>
            <p className="text-[11px] text-[#525866]">
              Próximo nível: {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp}
            </p>
          </div>
        </div>

        <div className="w-full h-3 rounded-full border-2 border-[#111318] bg-[#F5F6FA] overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: levelInfo.progressPct / 100 }}
            transition={timing('data')}
            className="h-full origin-left bg-[#E63946]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {BAYGYM_BADGES.map((badge) => {
            const unlocked = unlockedSet.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-2.5 rounded-xl border-2 border-[#111318] flex items-start gap-2 ${
                  unlocked ? 'bg-white' : 'bg-slate-100 opacity-60'
                }`}
              >
                <Award aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand)]" />
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight flex items-center gap-1">
                    {badge.title}
                    {unlocked && <Award className="w-3 h-3 text-[#10B981] shrink-0" />}
                  </p>
                  <p className="text-[10px] text-[#525866] leading-snug mt-0.5">
                    {badge.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Manually Disabled Exercises with 1-tap Re-enable */}
      <section className="bay-card p-4 space-y-2.5" aria-label="Exercícios desativados manualmente">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-base flex items-center gap-1.5">
            <Ban className="w-4 h-4 text-[#E63946]" />
            Exercícios Desativados
          </h3>
          <span className="text-xs font-mono-num font-bold text-[#525866]">
            {disabledExercises.length}
          </span>
        </div>

        {disabledExercises.length > 0 && (
          <p className="text-xs text-[#525866]">A próxima revisão levará em conta os exercícios desativados.</p>
        )}

        {disabledExercises.length === 0 ? (
          <p className="text-xs font-semibold text-[#059669] py-1">
            Nenhum exercício desativado no momento.
          </p>
        ) : (
          <div className="space-y-2">
            {disabledExercises.map((item) => {
              const cat = getCatalogExercise(item.exercicio_id);
              return (
                <div
                  key={item.exercicio_id}
                  className="p-3 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{cat?.nome ?? item.exercicio_id}</p>
                    <p className="text-[11px] text-[#525866] truncate">{item.motivo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleExerciseDisabled(item.exercicio_id, false)}
                    className="bay-btn bay-btn-soft text-xs px-3 min-h-[44px] shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#10B981]" />
                    Reativar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

import { useSavedNotice } from '../useSavedNotice';
import {
  DailyDateSelector,
  formatRoutineHeadingSuffix,
  formatShortBrDate,
  shiftIsoDays,
} from '../DailyDateSelector';
import { timing } from '@/components/movement';
import {Expand} from '@/components/Expand';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Check, Minus, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

const SLEEP_QUALITY_META: Array<{
  score: 1 | 2 | 3 | 4 | 5;

  label: string;
}> = [
  { score: 1, label: 'Péssimo' },
  { score: 2, label: 'Ruim' },
  { score: 3, label: 'Regular' },
  { score: 4, label: 'Bom' },
  { score: 5, label: 'Recarga 100%' },
];

export const SleepTab: React.FC = () => {
  const { todayIso, resolvedDay, recentSleepLogs, saveSleepLog } = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      resolvedDay: s.resolvedDay,
      recentSleepLogs: s.recentSleepLogs,
      saveSleepLog: s.saveSleepLog,
    }))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  useEffect(() => {
    setSelectedDate((prev) => (prev > todayIso ? todayIso : prev));
  }, [todayIso]);

  const sleepMeta = resolvedDay?.sleepMeta ?? { min: 7, ideal: 8 };
  const selectedSleepLog = useMemo(
    () => recentSleepLogs.find((s) => s.date.slice(0, 10) === selectedDate) ?? null,
    [recentSleepLogs, selectedDate]
  );
  const headingSuffix = formatRoutineHeadingSuffix(selectedDate, todayIso);

  const [hours, setHours] = useState<number>(selectedSleepLog?.horas_sono ?? sleepMeta.ideal);
  const [quality, setQuality] = useState<1 | 2 | 3 | 4 | 5>(selectedSleepLog?.qualidade_sono ?? 4);
  const [note, setNote] = useState<string>(selectedSleepLog?.observacao ?? '');
  const [savedNotice, showSavedNotice] = useSavedNotice();

  useEffect(() => {
    if (selectedSleepLog) {
      setHours(selectedSleepLog.horas_sono);
      setQuality(selectedSleepLog.qualidade_sono);
      setNote(selectedSleepLog.observacao ?? '');
    } else {
      setHours(sleepMeta.ideal);
      setQuality(4);
      setNote('');
    }
  }, [selectedDate, selectedSleepLog, sleepMeta.ideal]);

  const adjustHours = (delta: number) => {
    setHours((prev) => {
      const next = Math.round((prev + delta) * 2) / 2;
      return Math.min(12, Math.max(3, next));
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSleepLog(hours, quality, note, selectedDate);
    showSavedNotice();
  };

  const last7Days = useMemo(() => {
    const map = new Map(recentSleepLogs.map((s) => [s.date.slice(0, 10), s]));
    return Array.from({ length: 7 }, (_, idx) => {
      const date = shiftIsoDays(todayIso, idx - 6);
      const log = map.get(date) ?? null;
      return {
        date,
        label: formatShortBrDate(date),
        log,
      };
    });
  }, [recentSleepLogs, todayIso]);

  const showWarning = hours < sleepMeta.min || quality <= 2;

  return (
    <div className="space-y-4 pb-6">
      <DailyDateSelector
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={setSelectedDate}
        contextLabel="data do sono"
      />

      <section className="bay-card p-4 space-y-4" aria-label={`Registro de sono ${headingSuffix}`}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display font-bold text-lg">Sono {headingSuffix}</h2>
          <span className="bay-pill bg-white text-[#111318] font-mono-num">
            Meta {sleepMeta.min}h–{sleepMeta.ideal}h
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Hours Stepper + Slider */}
          <div className="p-3.5 rounded-2xl bg-[#F5F6FA] border-2 border-[#111318] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Diminuir 0.5 hora de sono"
                onClick={() => adjustHours(-0.5)}
                className="w-11 h-11 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center"
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="text-center">
                <p className="font-mono-num font-bold text-3xl text-[#111318]">
                  {hours.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h
                </p>
                <p className="text-[11px] font-bold text-[#525866]">
                  {hours >= sleepMeta.ideal
                    ? 'Na faixa ideal'
                    : hours >= sleepMeta.min
                      ? 'Acima do mínimo'
                      : `Abaixo do mínimo (${sleepMeta.min}h)`}
                </p>
              </div>

              <button
                type="button"
                aria-label="Aumentar 0.5 hora de sono"
                onClick={() => adjustHours(0.5)}
                className="w-11 h-11 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <label htmlFor="sleep-hours-slider" className="visually-hidden">
              Horas estimadas de sono
            </label>
            <input
              id="sleep-hours-slider"
              type="range"
              min={3}
              max={12}
              step={0.5}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="w-full accent-[#6366F1] h-3"
            />
          </div>

          {/* Quality 1–5 Cartoon Icons */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#525866]">
              Qualidade do Sono (1–5)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {SLEEP_QUALITY_META.map((item) => {
                const active = quality === item.score;
                return (
                  <button
                    key={item.score}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuality(item.score)}
                    className={`min-h-[64px] rounded-xl border-2 border-[#111318] p-1.5 flex flex-col items-center justify-center gap-0.5 transition-all ${
                      active ? 'shadow-[0_3px_0_#111318] -translate-y-0.5' : 'bg-white'
                    }`}
                  >
                    <span className="score-mark flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solid)] text-sm font-bold text-white">{item.score}</span>

                    <span className="text-[9px] font-bold leading-tight text-center">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Discreet Recovery Warning */}
          <Expand>{showWarning && (
            <div
              role="note"
              className="p-3 rounded-xl bg-[#FEF3C7] border border-[#F59E0B] text-xs font-medium text-[#78350F] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                {hours < sleepMeta.min ? 'Você dormiu menos que a meta.' : 'Você indicou que dormiu mal.'}
              </span>
            </div>
          )}</Expand>

          <details className="space-y-1">
            <summary className="cursor-pointer text-xs font-bold">Adicionar observação</summary>
            <label htmlFor="sleep-note" className="visually-hidden">Observação sobre o sono</label>
            <input
              id="sleep-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: acordei de madrugada"
              className="bay-input text-sm"
            />
          </details>

          <button type="submit" className="bay-btn bay-btn-primary w-full text-sm">
            <Check className="w-4 h-4" />
            {selectedSleepLog ? 'Atualizar sono' : 'Salvar sono'}
          </button>

          {savedNotice && (
            <p className="text-center text-xs font-bold text-[#059669]">
              Sono salvo.
            </p>
          )}
        </form>
      </section>

      {/* 7-Day Sleep Trend Chart */}
      <section className="bay-card p-4 space-y-3" aria-label="Tendência de sono nos últimos 7 dias">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Sono nos últimos 7 dias</h3>
          <span className="text-[11px] font-bold text-[#525866]">
            Meta ≥ {sleepMeta.min}h
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 items-end h-36 pt-2">
          {last7Days.map(({ date, label, log }) => {
            const unfilled = !log;
            const heightPct = log ? Math.min(100, Math.round((log.horas_sono / 10) * 100)) : 0;
            const lowAlert = Boolean(log && (log.horas_sono < sleepMeta.min || log.qualidade_sono <= 2));
            const isSelected = date === selectedDate;
            const barColor = !log
              ? ''
              : lowAlert
                ? 'bg-[#F59E0B]'
                : log.horas_sono >= sleepMeta.ideal
                  ? 'bg-[#10B981]'
                  : 'bg-[#6366F1]';

            return (
              <button
                key={date}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedDate(date)}
                className="daily-chart-day flex flex-col items-center gap-1 h-full justify-end bg-transparent border-0 p-0 cursor-pointer"
              >
                <span className="text-[10px] font-mono-num font-bold text-[#111318]">
                  {log ? `${log.horas_sono.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h` : '—'}
                </span>
                <div
                  className={`w-full flex-1 rounded-lg flex items-end overflow-hidden ${
                    unfilled
                      ? 'border-2 border-dashed border-slate-400 bg-slate-100'
                      : 'border-2 border-[#111318] bg-[#EEF2FF]'
                  }`}
                >
                  {log && (
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: Math.max(12, heightPct) / 100 }}
                      style={{height:"100%",transformOrigin:"bottom"}}
                      transition={timing('data')}
                      className={`w-full ${barColor}`}
                    />
                  )}
                </div>
                {log ? (
                  <span
                    className={`text-[10px] font-bold px-1 rounded ${
                      lowAlert ? 'bg-amber-100 text-amber-900' : 'bg-indigo-100 text-indigo-900'
                    }`}
                  >
                    <span className="visually-hidden">Qualidade </span>{log.qualidade_sono}/5
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">—</span>
                )}
                <span
                  className={`text-[10px] font-bold ${
                    isSelected ? 'text-[var(--brand)]' : date === todayIso ? 'text-[#E63946]' : 'text-[#525866]'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

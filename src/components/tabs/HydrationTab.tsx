import { RecordList, useRecordMotion } from '../RecordList';
import {
  DailyDateSelector,
  formatRoutineHeadingSuffix,
  formatShortBrDate,
  shiftIsoDays,
} from '../DailyDateSelector';
import { timing } from '@/components/movement';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Droplets, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { HydrationMode } from '@/core/types/logs';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

export const HydrationTab: React.FC = () => {
  const recordMotion = useRecordMotion();
  const {
    todayIso,
    resolvedDay,
    allHydrationLogs,
    addHydration,
    deleteHydrationLog,
  } = useBayGymStore(
    useShallow((s) => ({
      todayIso: s.todayIso,
      resolvedDay: s.resolvedDay,
      allHydrationLogs: s.allHydrationLogs,
      addHydration: s.addHydration,
      deleteHydrationLog: s.deleteHydrationLog,
    }))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  useEffect(() => {
    setSelectedDate((prev) => (prev > todayIso ? todayIso : prev));
  }, [todayIso]);

  const dayHydrationLogs = useMemo(
    () => allHydrationLogs.filter((h) => h.date.slice(0, 10) === selectedDate),
    [allHydrationLogs, selectedDate]
  );

  const headingSuffix = formatRoutineHeadingSuffix(selectedDate, todayIso);
  const metaMl = resolvedDay?.hydrationMetaMl ?? 2500;
  const consumedMl = useMemo(
    () => dayHydrationLogs.reduce((acc, h) => acc + h.agua_ml, 0),
    [dayHydrationLogs]
  );
  const pct = Math.min(100, Math.round((consumedMl / Math.max(1, metaMl)) * 100));
  const remainingMl = Math.max(0, metaMl - consumedMl);

  const [inputMode, setInputMode] = useState<HydrationMode>('copos');
  const [customMl, setCustomMl] = useState<string>('250');
  const [estimateMl, setEstimateMl] = useState<number>(metaMl);

  const last7Days = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const log of allHydrationLogs) {
      const key = log.date.slice(0, 10);
      byDate.set(key, (byDate.get(key) ?? 0) + log.agua_ml);
    }
    return Array.from({ length: 7 }, (_, idx) => {
      const date = shiftIsoDays(todayIso, idx - 6);
      const total = byDate.has(date) ? byDate.get(date)! : null;
      return {
        date,
        label: formatShortBrDate(date),
        totalMl: total,
        pct: total !== null ? Math.min(100, Math.round((total / Math.max(1, metaMl)) * 100)) : 0,
      };
    });
  }, [allHydrationLogs, todayIso, metaMl]);

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(customMl) || 0);
    if (val <= 0) return;
    await addHydration(val, 'copos', selectedDate);
    setCustomMl('250');
  };

  const handleSaveEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (estimateMl <= 0) return;
    await addHydration(estimateMl, 'estimativa_fim_dia', selectedDate);
  };

  return (
    <div className="water-screen pb-6">
      <DailyDateSelector
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={setSelectedDate}
        contextLabel="data da hidratação"
      />

      {/* Animated Cartoon Liquid Water-Tank Gauge */}
      <section className="bay-card p-4 space-y-3.5" aria-label={`Medidor de hidratação ${headingSuffix}`}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display font-bold text-lg">Água {headingSuffix}</h2>
          <div className="text-right">
            <p className="font-mono-num font-bold text-lg text-[#111318]">
              {consumedMl} mililitros
            </p>
            <p className="text-[11px] font-bold text-[#525866]">Meta de {metaMl} mililitros</p>
          </div>
        </div>

        {/* Tank Container */}
        <div className="relative h-40 w-full rounded-2xl border-2 border-[#111318] bg-[#F0F9FF] overflow-hidden flex items-center justify-center">
          <motion.div
            initial={{ height: '0%' }}
            animate={{ height: `${pct}%` }}
            transition={timing('data')}
            className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#0284C7] via-[#0EA5E9] to-[#38BDF8]"
          >
            {consumedMl > 0 && (
              <>
                <svg
                  aria-hidden="true"
                  className="wave"
                  viewBox="0 0 400 20"
                  preserveAspectRatio="none"
                >
                  <path fill="#38bdf8" d="M0,10 Q50,-4 100,10 T200,10 T300,10 T400,10 V20 H0 Z" />
                </svg>
                <div className="bubbles" key={`${selectedDate}-${consumedMl}`} aria-hidden="true">
                  {Array.from({ length: 16 }, (_, i) => (
                    <i
                      key={i}
                      style={{
                        left: i * 6 + 2 + '%',
                        animationDelay: (i % 5) * 0.12 + 's',
                        width: 7 + (i % 4) * 4,
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </motion.div>

          <div className="relative z-10 text-center bg-white/85 backdrop-blur-xs border-2 border-[#111318] rounded-2xl px-4 py-2 shadow-[0_3px_0_#111318]">
            <p className="font-display font-bold text-lg text-[#111318] font-mono-num">{pct}%</p>
            <p className="text-xs font-bold text-[#0C4A6E]">
              {remainingMl === 0 ? 'Meta atingida' : `Faltam ${remainingMl} mililitros`}
            </p>
          </div>
        </div>

        {/* Mode Toggle: Copos vs Estimativa Fim do Dia */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={inputMode === 'copos'}
            onClick={() => setInputMode('copos')}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1.5 ${
              inputMode === 'copos' ? 'bg-[#0EA5E9] text-white' : 'bg-white text-[#111318]'
            }`}
          >
            <Droplets className="w-4 h-4" />
            Por copos
          </button>
          <button
            type="button"
            aria-pressed={inputMode === 'estimativa_fim_dia'}
            onClick={() => setInputMode('estimativa_fim_dia')}
            className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold flex items-center justify-center gap-1.5 ${
              inputMode === 'estimativa_fim_dia'
                ? 'bg-[#0EA5E9] text-white'
                : 'bg-white text-[#111318]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Estimativa do dia
          </button>
        </div>

        {inputMode === 'copos' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[200, 300, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => void addHydration(ml, 'copos', selectedDate)}
                  className="bay-btn bay-btn-soft flex-col"
                >
                  +{ml} <span className="text-xs">mililitros</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomSubmit} className="flex gap-2">
              <label htmlFor="custom-water-ml" className="visually-hidden">
                Quantidade personalizada em mL
              </label>
              <input
                id="custom-water-ml"
                type="number"
                min={50}
                max={3000}
                step={50}
                value={customMl}
                onChange={(e) => setCustomMl(e.target.value)}
                className="bay-input text-sm font-mono-num flex-1"
                placeholder="Outro valor em mililitros"
              />
              <button type="submit" className="bay-btn bay-btn-ink text-xs px-4 shrink-0">
                Adicionar
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleSaveEstimate} className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <label htmlFor="estimate-water-slider">Total estimado do dia</label>
              <span className="font-mono-num text-sm text-[#0284C7]">
                {(estimateMl / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} litros ({estimateMl} mililitros)
              </span>
            </div>
            <input
              id="estimate-water-slider"
              type="range"
              min={500}
              max={5000}
              step={100}
              value={estimateMl}
              onChange={(e) => setEstimateMl(Number(e.target.value))}
              className="w-full accent-[#0EA5E9] h-3"
            />
            <button type="submit" className="bay-btn bay-btn-primary w-full text-sm">
              Adicionar {estimateMl} mililitros
            </button>
          </form>
        )}
      </section>

      {/* 7-Day Hydration Bar Chart (tap any day to inspect/edit) */}
      <section
        className="bay-card p-4 space-y-3"
        aria-label="Gráfico de hidratação dos últimos 7 dias"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Litros nos últimos 7 dias</h3>
          <span className="text-[11px] font-semibold text-[#525866]">Toque em um dia</span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 items-end h-32 pt-3">
          {last7Days.map((day) => {
            const unfilled = day.totalMl === null;
            const hitGoal = day.totalMl !== null && day.totalMl >= metaMl;
            const isSelected = day.date === selectedDate;
            return (
              <button
                key={day.date}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedDate(day.date)}
                className="daily-chart-day flex flex-col items-center gap-1 h-full justify-end bg-transparent border-0 p-0 cursor-pointer"
                title={
                  unfilled
                    ? `${day.label}: Não preenchido`
                    : `${day.label}: ${day.totalMl} mililitros`
                }
              >
                <span className="text-[10px] font-mono-num font-bold text-[#525866]">
                  {unfilled ? '—' : `${(day.totalMl! / 1000).toLocaleString('pt-BR')}`}
                </span>
                <div
                  className={`w-full flex-1 rounded-lg flex items-end overflow-hidden ${
                    unfilled
                      ? 'border-2 border-dashed border-slate-400 bg-slate-100'
                      : 'border-2 border-[#111318] bg-[#F0F9FF]'
                  }`}
                >
                  {!unfilled && (
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: Math.max(8, day.pct) / 100 }}
                      style={{height:"100%",transformOrigin:"bottom"}}
                      transition={timing('data')}
                      className={`w-full ${hitGoal ? 'bg-[#10B981]' : 'bg-[#0EA5E9]'}`}
                    />
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold ${
                    isSelected ? 'text-[var(--brand)]' : day.date === todayIso ? 'text-[#E63946]' : 'text-[#525866]'
                  }`}
                >
                  {day.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day's Entries with Undo/Delete */}
      <section className="bay-card p-4 space-y-2.5" aria-label={`Registros de água ${headingSuffix}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Registros {headingSuffix}</h3>
          <span className="text-xs font-mono-num font-bold text-[#525866]">
            {dayHydrationLogs.length} {dayHydrationLogs.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {dayHydrationLogs.length === 0 ? (
          <p className="text-xs text-[#525866] py-1">
            {selectedDate === todayIso ? 'Nenhum registro ainda hoje.' : `Nenhum registro ${headingSuffix}.`}
          </p>
        ) : (
          <RecordList>
            {[...dayHydrationLogs].reverse().map((entry) => {
              const timeStr = entry.logged_at.slice(11, 16);
              return (
                <motion.div
                  {...recordMotion}
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-[#F5F6FA] border-2 border-[#111318] flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-mono-num font-bold text-sm">+{entry.agua_ml} mililitros</p>
                    <p className="text-[11px] text-[#525866]">
                      {entry.modo_registro === 'estimativa_fim_dia'
                        ? 'Estimativa do dia'
                        : 'Por copos'}{' '}
                      · {timeStr}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Desfazer registro de ${entry.agua_ml} mililitros`}
                    onClick={() => void deleteHydrationLog(entry.id)}
                    className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white text-[#E63946] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </motion.div>
              );
            })}
          </RecordList>
        )}
      </section>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Check, Minus, Moon, Plus } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';

const SLEEP_QUALITY_META: Array<{
  score: 1 | 2 | 3 | 4 | 5;
  emoji: string;
  label: string;
  bg: string;
}> = [
  { score: 1, emoji: '🪫', label: 'Péssimo', bg: '#FEE2E2' },
  { score: 2, emoji: '😴', label: 'Ruim', bg: '#FFEDD5' },
  { score: 3, emoji: '😐', label: 'Regular', bg: '#FEF3C7' },
  { score: 4, emoji: '😊', label: 'Bom', bg: '#DBEAFE' },
  { score: 5, emoji: '🔋', label: 'Recarga 100%', bg: '#D1FAE5' },
];

function shiftIsoDays(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function shortDayLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export const SleepTab: React.FC = () => {
  const { todayIso, resolvedDay, todaySleepLog, recentSleepLogs, saveSleepLog } = useBayGymStore();

  const sleepMeta = resolvedDay?.sleepMeta ?? { min: 7, ideal: 8 };

  const [hours, setHours] = useState<number>(todaySleepLog?.horas_sono ?? sleepMeta.ideal);
  const [quality, setQuality] = useState<1 | 2 | 3 | 4 | 5>(todaySleepLog?.qualidade_sono ?? 4);
  const [note, setNote] = useState<string>(todaySleepLog?.observacao ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (todaySleepLog) {
      setHours(todaySleepLog.horas_sono);
      setQuality(todaySleepLog.qualidade_sono);
      setNote(todaySleepLog.observacao ?? '');
    }
  }, [todaySleepLog]);

  const adjustHours = (delta: number) => {
    setHours((prev) => {
      const next = Math.round((prev + delta) * 2) / 2;
      return Math.min(12, Math.max(3, next));
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSleepLog(hours, quality, note);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const last7Days = useMemo(() => {
    const map = new Map(recentSleepLogs.map((s) => [s.date.slice(0, 10), s]));
    return Array.from({ length: 7 }, (_, idx) => {
      const date = shiftIsoDays(todayIso, idx - 6);
      const log = map.get(date) ?? null;
      return {
        date,
        label: shortDayLabel(date),
        log,
      };
    });
  }, [recentSleepLogs, todayIso]);

  const showWarning = hours < sleepMeta.min || quality <= 2;

  return (
    <div className="space-y-4 pb-6">
      <section className="bay-card p-4 space-y-4" aria-label="Registro de sono de hoje">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="bay-pill bg-[#E0E7FF] text-[#312E81]">
              <Moon className="w-3.5 h-3.5 text-[#6366F1]" />
              Recarga Neural
            </span>
            <h2 className="font-display font-bold text-lg mt-1.5">Sono & Recuperação</h2>
          </div>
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
                  {hours.toFixed(1)}h
                </p>
                <p className="text-[11px] font-bold text-[#525866]">
                  {hours >= sleepMeta.ideal
                    ? 'Na faixa ideal! 🔋'
                    : hours >= sleepMeta.min
                      ? 'Acima do mínimo'
                      : `Abaixo da meta mínima (${sleepMeta.min}h)`}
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
                      active ? 'shadow-[0_3px_0_#111318] -translate-y-0.5' : 'bg-white opacity-80'
                    }`}
                    style={active ? { backgroundColor: item.bg } : undefined}
                  >
                    <span className="text-lg leading-none">{item.emoji}</span>
                    <span className="font-mono-num text-[11px] font-bold">{item.score}</span>
                    <span className="text-[9px] font-bold leading-tight text-center">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Discreet Recovery Warning */}
          {showWarning && (
            <div
              role="note"
              className="p-3 rounded-xl bg-[#FEF3C7] border border-[#F59E0B] text-xs font-medium text-[#78350F] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                Recarga baixa detectada ({hours.toFixed(1)}h · qualidade {quality}/5). Se ocorrer
                por 3+ dias na semana, a revisão pode sugerir ajuste de sono/volume.
              </span>
            </div>
          )}

          {/* Optional Short Note */}
          <div className="space-y-1">
            <label htmlFor="sleep-note" className="text-xs font-bold block">
              Observação curta (opcional)
            </label>
            <input
              id="sleep-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: acordei 1x de madrugada, cafeína tarde..."
              className="bay-input text-sm"
            />
          </div>

          <button type="submit" className="bay-btn bay-btn-primary w-full text-sm">
            <Check className="w-4 h-4" />
            {todaySleepLog ? 'Atualizar Sono de Hoje' : 'Salvar Sono de Hoje'}
          </button>

          {savedNotice && (
            <p className="text-center text-xs font-bold text-[#059669]">
              Sono salvo com sucesso! 🌙
            </p>
          )}
        </form>
      </section>

      {/* 7-Day Sleep Trend Chart */}
      <section className="bay-card p-4 space-y-3" aria-label="Tendência de sono nos últimos 7 dias">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Tendência de Sono (7d)</h3>
          <span className="text-[11px] font-bold text-[#525866]">
            Meta ≥ {sleepMeta.min}h
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 items-end h-36 pt-2">
          {last7Days.map(({ date, label, log }) => {
            const unfilled = !log;
            const heightPct = log ? Math.min(100, Math.round((log.horas_sono / 10) * 100)) : 0;
            const lowAlert = Boolean(log && (log.horas_sono < sleepMeta.min || log.qualidade_sono <= 2));
            const barColor = !log
              ? ''
              : lowAlert
                ? 'bg-[#F59E0B]'
                : log.horas_sono >= sleepMeta.ideal
                  ? 'bg-[#10B981]'
                  : 'bg-[#6366F1]';

            return (
              <div key={date} className="flex flex-col items-center gap-1 h-full justify-end">
                <span className="text-[10px] font-mono-num font-bold text-[#111318]">
                  {log ? `${log.horas_sono.toFixed(1)}h` : '—'}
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
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(12, heightPct)}%` }}
                      transition={{ type: 'spring', stiffness: 200, damping: 24 }}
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
                    Q{log.qualidade_sono}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">—</span>
                )}
                <span
                  className={`text-[10px] font-bold ${
                    date === todayIso ? 'text-[#E63946]' : 'text-[#525866]'
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

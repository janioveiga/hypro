import React, { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { shiftIsoDays } from '@/core/utils/timeAndId';

export { shiftIsoDays };

/**
 * Keeps selected routine date in sync with `todayIso`:
 * - Clamps to `todayIso` if selected date would be in the future.
 * - Automatically advances to the new `todayIso` across midnight rollover when the user was viewing Hoje.
 */
export function useRoutineDate(todayIso: string): [string, React.Dispatch<React.SetStateAction<string>>] {
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const prevTodayRef = useRef<string>(todayIso);

  useEffect(() => {
    const prevToday = prevTodayRef.current;
    prevTodayRef.current = todayIso;
    setSelectedDate((prev) => {
      if (prev === prevToday && prevToday !== todayIso) return todayIso;
      if (prev > todayIso) return todayIso;
      return prev;
    });
  }, [todayIso]);

  return [selectedDate, setSelectedDate];
}

export function formatShortBrDate(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}`;
}

export function formatFullBrDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function formatRoutineHeadingSuffix(selectedDate: string, todayIso: string): string {
  const safeSelected = selectedDate.slice(0, 10);
  const safeToday = todayIso.slice(0, 10);
  if (safeSelected === safeToday) return 'de hoje';
  if (safeSelected === shiftIsoDays(safeToday, -1)) return 'de ontem';
  return `de ${formatShortBrDate(safeSelected)}`;
}

function formatDayHeadline(selectedDate: string, todayIso: string): string {
  const safeSelected = selectedDate.slice(0, 10);
  const safeToday = todayIso.slice(0, 10);
  const shortBr = formatShortBrDate(safeSelected);
  if (safeSelected === safeToday) return `Hoje · ${shortBr}`;
  if (safeSelected === shiftIsoDays(safeToday, -1)) return `Ontem · ${shortBr}`;
  try {
    const [y, m, d] = safeSelected.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    const weekday = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'short',
      timeZone: 'UTC',
    })
      .format(dt)
      .replace(/\.$/, '');
    const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
    return `${capitalized} · ${formatFullBrDate(safeSelected)}`;
  } catch {
    return formatFullBrDate(safeSelected);
  }
}

interface DailyDateSelectorProps {
  selectedDate: string;
  todayIso: string;
  onChange: (nextIso: string) => void;
  contextLabel?: string;
}

export const DailyDateSelector: React.FC<DailyDateSelectorProps> = ({
  selectedDate,
  todayIso,
  onChange,
  contextLabel = 'data dos registros',
}) => {
  const inputId = useId();
  const safeToday = todayIso.slice(0, 10);
  const safeSelected = selectedDate.slice(0, 10) > safeToday ? safeToday : selectedDate.slice(0, 10);
  const isToday = safeSelected === safeToday;

  const handleSelect = (raw: string) => {
    const cleaned = raw.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return;
    onChange(cleaned > safeToday ? safeToday : cleaned);
  };

  return (
    <section
      className="daily-date-bar bay-card-sm"
      aria-label={`Selecionar ${contextLabel}`}
      data-retroactive={!isToday ? 'true' : 'false'}
    >
      <div className="daily-date-bar-row">
        <button
          type="button"
          aria-label="Dia anterior"
          onClick={() => handleSelect(shiftIsoDays(safeSelected, -1))}
          className="bay-btn bay-btn-soft daily-date-step"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>

        <div className="daily-date-center">
          <span className="daily-date-headline">
            <CalendarDays size={14} aria-hidden="true" />
            {formatDayHeadline(safeSelected, safeToday)}
          </span>
          <label htmlFor={inputId} className="visually-hidden">
            Escolher data
          </label>
          <input
            id={inputId}
            type="date"
            max={safeToday}
            value={safeSelected}
            onChange={(e) => handleSelect(e.target.value)}
            className="daily-date-input"
          />
        </div>

        <button
          type="button"
          aria-label="Próximo dia"
          disabled={isToday}
          onClick={() => handleSelect(shiftIsoDays(safeSelected, 1))}
          className="bay-btn bay-btn-soft daily-date-step"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      {!isToday && (
        <div role="status" className="daily-date-retro-row">
          <span className="daily-date-retro-text">
            Registrando em dia anterior ({formatFullBrDate(safeSelected)})
          </span>
          <button
            type="button"
            onClick={() => onChange(safeToday)}
            className="bay-btn bay-btn-soft daily-date-today-btn"
          >
            <RotateCcw size={13} aria-hidden="true" />
            Voltar para hoje
          </button>
        </div>
      )}
    </section>
  );
};

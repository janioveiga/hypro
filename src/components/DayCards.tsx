import { useMonitoring } from './settings/useMonitoring';
import type { Monitoring } from '@/core/storage/monitoring';
import { WeeklyFocus } from './WeeklyFocus';
import { EnergyToday } from './Energy';
import { useShowCalories } from './CaloriePreference';
import { DataFade } from './DataFade';
import { useRef } from 'react';
import { useSequence } from './movement';
import { Droplets, MoonStar, Utensils } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';
export function DailyOverview({ training: _training = false }: { training?: boolean }) {
  const options = useMonitoring();
  const calories = useShowCalories();
  const habitCount =
    (options.waterToday ? 1 : 0) +
    (options.proteinToday ? 1 : 0) +
    (options.sleepToday ? 1 : 0);
  const totalItems = habitCount + (calories ? 1 : 0);
  if (!options.focusToday && totalItems === 0) return null;
  return (
    <div className="daily-overview">
      {options.focusToday && <WeeklyFocus />}
      {totalItems > 0 && (
        <section
          className="today-panel bay-card"
          aria-label="Acompanhamento de hoje"
          data-items={totalItems}
        >
          {habitCount > 0 && <DayCards options={options} />}
          {calories && <EnergyToday embedded />}
        </section>
      )}
    </div>
  );
}

function DayCards({ options }: { options: Monitoring }) {
  const s = useBayGymStore(
    useShallow((state) => ({
      todayIso: state.todayIso,
      resolvedDay: state.resolvedDay,
      todayHydrationLogs: state.todayHydrationLogs,
      todayMeals: state.todayMeals,
      todaySleepLog: state.todaySleepLog,
      setActiveTab: state.setActiveTab,
    }))
  );
  const cardsRef = useRef<HTMLDivElement>(null);
  useSequence(cardsRef, 'button', s.todayIso);
  const day = s.resolvedDay;
  if (!day) return null;
  const water = s.todayHydrationLogs.reduce((a, b) => a + b.agua_ml, 0);
  const protein = s.todayMeals.reduce((a, b) => a + b.proteina_g, 0);
  const sleep = s.todaySleepLog?.horas_sono;
  const cards = [
    {
      enabled: options.waterToday,
      tab: 'agua',
      label: 'Água',
      value: water / 1000,
      goal: day.hydrationMetaMl / 1000,
      unit: 'litros',
      icon: Droplets,
    },
    {
      enabled: options.proteinToday,
      tab: 'macros',
      label: 'Proteína',
      value: protein,
      goal: day.nutrition.proteina_g,
      unit: 'gramas',
      icon: Utensils,
    },
    {
      enabled: options.sleepToday,
      tab: 'sono',
      label: 'Sono',
      value: sleep,
      goal: day.sleepMeta.ideal,
      unit: 'horas',
      icon: MoonStar,
    },
  ] as const;
  const visibleCards = cards.filter((card) => card.enabled);
  if (!visibleCards.length) return null;
  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return (
    <div className="day-cards" data-count={visibleCards.length} ref={cardsRef}>
      {visibleCards.map(({ tab, label, value, goal, unit, icon: Icon }) => {
        const pct = Math.min(100, (100 * (value ?? 0)) / Math.max(0.1, goal));
        return (
          <button
            type="button"
            aria-label={'Ver meta de ' + label.toLowerCase()}
            key={tab}
            data-habit={tab}
            onClick={() => {
              s.setActiveTab(tab);
            }}
          >
            <i aria-hidden="true">
              <Icon size={18} />
            </i>
            <b>{label}</b>
            <span>
              {value == null ? (
                'Sem registro'
              ) : (
                <>
                  <strong>
                    <DataFade value={fmt(value)} />
                  </strong>{' '}
                  de <DataFade value={fmt(goal)} />{' '}
                  <span className="habit-unit">{unit}</span>
                </>
              )}
            </span>
            <div
              className="habit-progress"
              role="progressbar"
              aria-label={`Progresso de ${label.toLowerCase()}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
            >
              <div style={{ width: pct + '%' }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

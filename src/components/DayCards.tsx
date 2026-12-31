import { useMonitoring } from './settings/useMonitoring';
import type { Monitoring } from '@/core/storage/monitoring';
import { WeeklyFocus } from './WeeklyFocus';
import { EnergyToday } from './Energy';
import { useShowCalories } from './CaloriePreference';
import { DataFade } from './DataFade';
import { useRef } from 'react';
import { useSequence } from './movement';
import { Droplets, MoonStar, Utensils } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
export function DailyOverview({ training }: { training: boolean }) {
  const options = useMonitoring();
  const calories = useShowCalories();
  const habits =
    !training &&
    (options.waterToday || options.sleepToday || options.proteinToday);
  if (!options.focusToday && !habits && !calories) return null;
  return (
    <div className="daily-overview">
      {options.focusToday && <WeeklyFocus />}
      {habits && <DayCards options={options} />}
      {calories && <EnergyToday />}
    </div>
  );
}

function DayCards({ options }: { options: Monitoring }) {
  const s = useBayGymStore();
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
      {visibleCards.map(({ tab, label, value, goal, unit, icon: Icon }) => (
          <button
            aria-label={'Ver meta de ' + label.toLowerCase()}
            key={tab}
            onClick={() => {
              s.setActiveTab(tab);
            }}
          >
            <i>
              <Icon size={21} />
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
            <div>
              <div
                style={{
                  width:
                    Math.min(100, (100 * (value ?? 0)) / Math.max(0.1, goal)) +
                    '%',
                }}
              />
            </div>
          </button>
        ))}
    </div>
  );
}

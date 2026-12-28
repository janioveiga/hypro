import { DataFade } from "./DataFade";
import {useRef} from 'react';
import {useSequence} from './movement';
import { Droplets, MoonStar, Utensils } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
export function DayCards() {
  const s = useBayGymStore();
  const cardsRef = useRef<HTMLDivElement>(null);
  useSequence(cardsRef, "button", s.todayIso);
  const day = s.resolvedDay;
  if (!day) return null;
  const water = s.todayHydrationLogs.reduce((a, b) => a + b.agua_ml, 0);
  const protein = s.todayMeals.reduce((a, b) => a + b.proteina_g, 0);
  const sleep = s.todaySleepLog?.horas_sono;
  const cards = [
    {
      tab: 'agua',
      label: 'Água',
      value: water / 1000,
      goal: day.hydrationMetaMl / 1000,
      unit: 'litros',
      icon: Droplets,
    },
    {
      tab: 'macros',
      label: 'Proteína',
      value: protein,
      goal: day.nutrition.proteina_g,
      unit: 'gramas',
      icon: Utensils,
    },
    {
      tab: 'sono',
      label: 'Sono',
      value: sleep,
      goal: day.sleepMeta.ideal,
      unit: 'horas',
      icon: MoonStar,
    },
  ] as const;
  const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return (
    <div className="day-cards" ref={cardsRef}>
      {cards.map(({ tab, label, value, goal, unit, icon: Icon }) => (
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
            {value == null ? 'Sem registro' : <><strong><DataFade value={fmt(value)}/></strong> de <DataFade value={fmt(goal)}/> <span className="habit-unit">{unit}</span></>}
          </span>
          <div>
            <div
              style={{ width: Math.min(100, (100 * (value ?? 0)) / Math.max(0.1, goal)) + '%' }}
            />
          </div>
        </button>
      ))}
    </div>
  );
}

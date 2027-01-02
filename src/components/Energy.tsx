import { DataFade } from "./DataFade";
import { useShowCalories } from './CaloriePreference';
import { memo, useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import {
  activityHistory,
  dailyEnergy,
  type EnergyDay,
} from '@/core/engine/energy';
import { useBayGymStore } from '@/state/useBayGymStore';
import './Energy.css';

const quantity = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const calendar = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const amount = (value: number | null) =>
  value === null ? '—' : quantity.format(value);
const explanation =
  'Das calorias das refeições, descontamos o gasto em repouso estimado para 24 horas e as atividades registradas.';

function useEnergy(todayOnly: boolean) {
  const today = useBayGymStore((s) => s.todayIso);
  const workoutSessions = useBayGymStore((s) => s.workoutSessions);
  const exerciseExecutions = useBayGymStore((s) => s.exerciseExecutions);
  const setLogs = useBayGymStore((s) => s.setLogs);
  const allCardioLogs = useBayGymStore((s) =>
    todayOnly ? s.todayCardioLogs : s.allCardioLogs,
  );
  const recentCheckins = useBayGymStore((s) => s.recentCheckins);
  const profile = useBayGymStore((s) => s.userProfile);
  const initialWeight = profile?.peso_inicial_kg ?? null;
  const meals = useBayGymStore((s) =>
    todayOnly ? s.todayMeals : s.allMealLogs,
  );
  const date = todayOnly ? today : undefined;
  const activity = useMemo(
    () =>
      activityHistory(
        {
          workoutSessions,
          exerciseExecutions,
          setLogs,
          allCardioLogs,
          recentCheckins,
          initialWeight,
          profile,
        },
        date,
      ),
    [
      workoutSessions,
      exerciseExecutions,
      setLogs,
      allCardioLogs,
      recentCheckins,
      initialWeight,
      profile,
      date,
    ],
  );
  return useMemo(() => dailyEnergy(activity, meals), [activity, meals]);
}

function EnergyRow({
  day,
  today = false,
  embedded = false,
}: {
  day?: EnergyDay;
  today?: boolean;
  embedded?: boolean;
}) {
  const label = today
    ? embedded
      ? 'Saldo estimado'
      : 'Saldo estimado de hoje'
    : calendar.format(new Date(day!.date));
  const status = !day
    ? 'Sem registros'
    : day.needsWeight
      ? 'Falta o peso'
      : day.meals === null
        ? 'Sem refeições'
        : day.basal === null
          ? 'Sem gasto basal'
          : day.balance === null
            ? 'Falta a duração'
            : amount(day.balance) +
              ' calorias' +
              (day.partial ? ' · parcial' : '');
  return (
    <details className={embedded ? 'energy-row energy-row-embedded' : 'energy-row'}>
      <summary>
        {today && (
          <span className="energy-icon">
            <Flame size={18} aria-hidden />
          </span>
        )}
        <span className="energy-body">
          <span className="energy-line">
            <span>{label}</span>
            <strong><DataFade value={status}/></strong>
          </span>
          {day && (
            <span className="energy-line energy-caption">
              {today && day.basal !== null ? <>
                <span>Consumo <b>{amount(day.meals)}</b></span>
                <span>Gasto basal <b>{amount(day.basal)}</b></span>
                <span>Atividades <b>{amount(day.needsWeight ? null : (day.workout ?? 0) + (day.cardio ?? 0))}</b></span>
              </> : <>
                <span>Consumidas {amount(day.meals)}</span>
                <span>Gastas {amount(day.spent)}</span>
                {day.basal === null && (
                  day.meals !== null && !day.needsWeight
                    ? <span>Atividades {amount((day.workout ?? 0) + (day.cardio ?? 0))}</span>
                    : <span>Sem gasto basal</span>
                )}
              </>}
            </span>
          )}
        </span>
      </summary>
      {day && (
        <dl className="energy-breakdown">
          <div>
            <dt>{today && day.basal !== null ? 'Gasto total' : 'Refeições'}</dt>
            <dd>{amount(today && day.basal !== null ? day.spent : day.meals)}</dd>
          </div>
          <div>
            <dt>Gasto basal</dt>
            <dd>{amount(day.basal)}</dd>
          </div>
          <div>
            <dt>Treino</dt>
            <dd>{amount(day.workout)}</dd>
          </div>
          <div>
            <dt>Cardio</dt>
            <dd>{amount(day.cardio)}</dd>
          </div>
        </dl>
      )}
      {day?.needsWeight && (
        <p>
          Para estimar o gasto, informe o peso inicial no Perfil ou registre o
          peso na Autoavaliação.
        </p>
      )}
      {day && day.basal === null && (
        <p>Saldo indisponível sem gasto basal. A estimativa basal requer idade a partir de 18 anos, altura, peso e sexo feminino ou masculino no perfil.</p>
      )}
      {today && <p>{explanation}</p>}
    </details>
  );
}

export const EnergyToday = memo(function EnergyToday({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  return useShowCalories() ? <TodayCounter embedded={embedded} /> : null;
});

function TodayCounter({ embedded = false }: { embedded?: boolean }) {
  const rows = useEnergy(true);
  if (embedded) {
    return (
      <div className="energy-today energy-embedded" aria-label="Calorias de hoje">
        <EnergyRow today embedded day={rows[0]} />
      </div>
    );
  }
  return (
    <section className="bay-card energy-today" aria-label="Calorias de hoje">
      <EnergyRow today day={rows[0]} />
    </section>
  );
}

type Period = { start: string; end: string };
export const EnergyHistory = memo(function EnergyHistory(props: Period) {
  return useShowCalories() ? <HistoryCounter {...props} /> : null;
});

function HistoryCounter({ start, end }: Period) {
  const rows = useEnergy(false);
  const [older, setOlder] = useState(0);
  const throughToday = rows.filter((row) => row.date <= end);
  const recent = throughToday.filter((row) => row.date >= start).length;
  const visible = throughToday.slice(0, recent + older);
  return (
    <section
      className="bay-card energy-history"
      aria-label="Histórico de calorias"
    >
      <h3 className="font-display">
        <span className="energy-icon">
          <Flame size={18} aria-hidden />
        </span>
        Calorias estimadas
      </h3>
      <p>{explanation}</p>
      {visible.length === 0 && (
        <p>Sem refeições ou atividades registradas neste período.</p>
      )}
      {visible.map((row) => (
        <EnergyRow day={row} key={row.date} />
      ))}
      {visible.length < throughToday.length && (
        <button
          type="button"
          className="bay-btn bay-btn-soft"
          onClick={() => setOlder((count) => count + 28)}
        >
          Ver dias anteriores
        </button>
      )}
      {older > 0 && (
        <button
          type="button"
          className="bay-btn bay-btn-soft"
          onClick={() => setOlder(0)}
        >
          Voltar ao período
        </button>
      )}
    </section>
  );
}

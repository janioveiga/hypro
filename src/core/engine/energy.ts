import { restingEnergy, type RestingProfile } from './restingEnergy';
import {
  estimateHistoryCalories,
  historyCardioEstimate,
  historyWorkoutTime,
  summarizeHistoryWorkout,
} from './history';
import type {
  CardioLog,
  DailyCheckinLog,
  ExerciseExecutionLog,
  MealLog,
  SetLog,
  WorkoutSessionLog,
} from '@/core/types/logs';

interface ActivityInput {
  workoutSessions: readonly WorkoutSessionLog[];
  exerciseExecutions: readonly ExerciseExecutionLog[];
  setLogs: readonly SetLog[];
  allCardioLogs: readonly CardioLog[];
  recentCheckins: readonly Pick<DailyCheckinLog, 'date' | 'peso_jejum_kg'>[];
  initialWeight: number | null;
  profile?: RestingProfile | null;
}

// Share both the duration and the weight lookup with Treinos. Never apply a
// future measurement retrospectively. The initial weight remains optional.
export function activityHistory(input: ActivityInput, onlyDate?: string) {
  const relevant = (row: { date: string }) =>
    !onlyDate || row.date.slice(0, 10) === onlyDate;
  const sessions = input.workoutSessions.filter(relevant);
  const cardio = input.allCardioLogs.filter(relevant);
  const dates = new Set(
    [...sessions, ...cardio].map((row) => row.date.slice(0, 10)),
  );
  function weightsByDate(dates: Set<string>) {
    const weights = new Map<string, number | null>();
    const readings = input.recentCheckins
      .filter((row) => row.peso_jejum_kg !== null && row.peso_jejum_kg > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    let index = 0;
    let weight = input.initialWeight;
    for (const date of [...dates].sort()) {
      while (
        index < readings.length &&
        readings[index].date.slice(0, 10) <= date
      )
        weight = readings[index++].peso_jejum_kg;
      weights.set(date, weight && weight > 0 ? weight : null);
    }
    return weights;
  }
  const weights = weightsByDate(dates);
  const weightFor = (date: string) => weights.get(date.slice(0, 10)) ?? null;

  // Build the joins once instead of scanning all sets for every workout.
  const bySession = new Map(
    sessions.map((session) => [
      session.id,
      {
        executions: [] as ExerciseExecutionLog[],
        sets: [] as SetLog[],
      },
    ]),
  );
  if (sessions.length) {
    const target = new Map<string, SetLog[]>();
    for (const execution of input.exerciseExecutions) {
      const group = bySession.get(execution.session_id);
      if (group) {
        group.executions.push(execution);
        target.set(execution.id, group.sets);
      }
    }
    for (const set of input.setLogs)
      target.get(set.exercise_execution_id)?.push(set);
  }
  const workouts = sessions.map((session) => {
    const { executions, sets } = bySession.get(session.id)!;
    const timing = historyWorkoutTime(session, executions, sets);
    return {
      session,
      executions,
      sets,
      timing,
      summary: summarizeHistoryWorkout(executions, sets),
      calories:
        timing.seconds === null
          ? null
          : estimateHistoryCalories(
              3.5,
              weightFor(session.date),
              timing.seconds,
            ),
    };
  });
  const cardios = cardio.map((record) => ({
    record,
    ...historyCardioEstimate(record, weightFor(record.date)),
  }));
  return { workouts, cardios, weightsByDate, profile: input.profile };

}

interface Day {
  date: string;
  meals: number | null;
  workout: number | null;
  cardio: number | null;
  activeSeconds: number;
  needsWeight: boolean;
  partial: boolean;
}

// Use a full day of resting energy and subtract overlapping resting burn during exercise
// so 1 MET basal is never double-counted in daily total expenditure.
export function dailyEnergy(
  activity: ReturnType<typeof activityHistory>,
  meals: readonly Pick<MealLog, 'date' | 'calorias_kcal'>[],
) {
  const days = new Map<string, Day>();
  function dayOf(timestamp: string) {
    const date = timestamp.slice(0, 10);
    let day = days.get(date);
    if (!day) {
      day = {
        date,
        meals: null,
        workout: null,
        cardio: null,
        activeSeconds: 0,
        needsWeight: false,
        partial: false,
      };
      days.set(date, day);
    }
    return day;
  }
  for (const meal of meals) {
    const day = dayOf(meal.date);
    day.meals = (day.meals ?? 0) + meal.calorias_kcal;
  }
  for (const { session, timing, calories } of activity.workouts) {
    if (session.status === 'abandoned') continue;
    const day = dayOf(session.date);
    day.partial ||= timing.partial;
    if (calories !== null) {
      day.workout = (day.workout ?? 0) + calories;
      if (timing.seconds !== null) day.activeSeconds += Math.max(0, timing.seconds);
    } else if (timing.seconds !== null) {
      day.needsWeight = true;
    }
  }
  for (const { record, seconds, calories } of activity.cardios) {
    const day = dayOf(record.date);
    if (calories !== null) {
      day.cardio = (day.cardio ?? 0) + calories;
      day.activeSeconds += Math.max(0, seconds);
    } else {
      day.needsWeight = true;
    }
  }
  const weights = activity.weightsByDate(new Set(days.keys()));
  return [...days.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((day) => {
      const resting = restingEnergy(activity.profile ?? null, weights.get(day.date) ?? null);
      const basal = resting === null ? null : Math.round(resting);
      const grossExercise =
        day.workout === null && day.cardio === null
          ? null
          : (day.workout ?? 0) + (day.cardio ?? 0);
      // Avoid double-counting basal energy during active exercise minutes when basal is known
      const basalOverlap =
        resting !== null && day.activeSeconds > 0
          ? Math.round((resting * Math.min(86_400, day.activeSeconds)) / 86_400)
          : 0;
      const netExercise =
        grossExercise === null ? null : Math.max(0, Math.round((grossExercise - basalOverlap) * 10) / 10);
      const spent = basal === null ? grossExercise : basal + (netExercise ?? 0);
      const balance =
        day.meals === null || day.needsWeight || basal === null || (day.partial && grossExercise === null)
          ? null
          : Math.round((day.meals - (spent ?? 0)) * 10) / 10;
      return {
        date: day.date,
        meals: day.meals,
        workout: day.workout,
        cardio: day.cardio,
        needsWeight: day.needsWeight,
        partial: day.partial,
        basal,
        spent,
        balance,
      };
    });
}

export type EnergyDay = ReturnType<typeof dailyEnergy>[number];

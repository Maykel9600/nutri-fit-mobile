import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { habitRepository } from '@/data/repositories/habitRepository';
import { mealRepository } from '@/data/repositories/mealRepository';
import { workoutRepository } from '@/data/repositories/workoutRepository';
import { addDays, toDateKey } from '@/domain/diary/dates';
import { dayStatus, personalizeHabits, toValuesByDate } from '@/domain/habits/habits';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import {
  buildWeeklySummary,
  weekDays,
  weeklyInsights,
  type DayInput,
  type WeeklySummary,
} from '@/domain/summary/weekly';
import { useProfileStore } from '@/features/profile/useProfileStore';

export const summaryKeys = {
  all: ['summary'] as const,
  range: (from: string, to: string) => ['summary', from, to] as const,
};

/** Datos crudos de un rango de días: comidas, hábitos y entrenos agregados por día. */
async function loadDays(from: string, to: string) {
  const [meals, workouts, habits, logs] = await Promise.all([
    mealRepository.dailyTotals(from, to),
    workoutRepository.dailyTotals(from, to),
    habitRepository.listActive(),
    habitRepository.listLogs(from, to),
  ]);
  return { meals, workouts, habits, logs };
}

/**
 * Resumen de la semana que empieza en `start` y de la anterior (para comparar).
 * Lee de varias tablas, así que se recarga cada vez que la pantalla gana el foco
 * en lugar de depender de que cada mutación invalide esta clave.
 */
export function useWeeklySummary(start: string) {
  const profile = useProfileStore((s) => s.profile);
  const today = toDateKey(new Date());
  const prevStart = addDays(start, -7);
  const end = addDays(start, 6);

  const query = useQuery({
    queryKey: summaryKeys.range(prevStart, end),
    queryFn: () => loadDays(prevStart, end),
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const targets = useMemo(() => (profile ? buildNutritionPlan(profile).targets : undefined), [profile]);

  const result = useMemo(() => {
    if (!query.data) return undefined;
    const { meals, workouts, habits: rawHabits, logs } = query.data;
    const habits = personalizeHabits(rawHabits, profile);
    const byDate = toValuesByDate(logs);
    const mealsBy = new Map(meals.map((m) => [m.date, m]));
    const workoutsBy = new Map(workouts.map((w) => [w.date, w]));

    const inputFor = (date: string): DayInput => {
      const status = dayStatus(habits, byDate[date]);
      return {
        date,
        kcal: mealsBy.get(date)?.kcal ?? 0,
        proteinG: mealsBy.get(date)?.proteinG ?? 0,
        habitsDone: status.done,
        habitsTotal: status.total,
        habitsCompleted: status.completed,
        workouts: workoutsBy.get(date)?.workouts ?? 0,
        volumeKg: workoutsBy.get(date)?.volumeKg ?? 0,
      };
    };

    const build = (s: string): WeeklySummary => buildWeeklySummary(s, weekDays(s).map(inputFor), today, targets);
    const week = build(start);
    const previous = build(prevStart);
    return { week, previous, insights: weeklyInsights(week, targets, previous) };
  }, [query.data, profile, start, prevStart, today, targets]);

  return {
    ...result,
    targets,
    today,
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}

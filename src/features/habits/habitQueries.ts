import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { habitRepository, type HabitLog } from '@/data/repositories/habitRepository';
import { addDays, toDateKey } from '@/domain/diary/dates';
import {
  bestStreak,
  currentStreak,
  dayStatus,
  personalizeHabits,
  STREAK_LOOKBACK_DAYS,
  toValuesByDate,
} from '@/domain/habits/habits';
import { useProfileStore } from '@/features/profile/useProfileStore';

export const habitKeys = {
  all: ['habits'] as const,
  list: ['habits', 'list'] as const,
  logs: (today: string) => ['habits', 'logs', today] as const,
};

/**
 * Hábitos (con objetivos personalizados) y registros del último año.
 * Son pocos datos locales: se calcula todo en memoria con funciones puras.
 */
export function useHabitsData() {
  const today = toDateKey(new Date());
  const profile = useProfileStore((s) => s.profile);

  const habitsQuery = useQuery({ queryKey: habitKeys.list, queryFn: () => habitRepository.listActive() });
  const logsQuery = useQuery({
    queryKey: habitKeys.logs(today),
    queryFn: () => habitRepository.listLogs(addDays(today, -(STREAK_LOOKBACK_DAYS - 1)), today),
  });

  const habits = useMemo(() => personalizeHabits(habitsQuery.data ?? [], profile), [habitsQuery.data, profile]);
  const byDate = useMemo(() => toValuesByDate(logsQuery.data ?? []), [logsQuery.data]);
  const stats = useMemo(
    () => ({
      today: dayStatus(habits, byDate[today]),
      streak: currentStreak(habits, byDate, today),
      best: bestStreak(habits, byDate, today),
    }),
    [habits, byDate, today],
  );

  return {
    today,
    habits,
    byDate,
    stats,
    isPending: habitsQuery.isPending || logsQuery.isPending,
    isError: habitsQuery.isError || logsQuery.isError,
    refetch: () => Promise.all([habitsQuery.refetch(), logsQuery.refetch()]),
  };
}

/** Actualización optimista: el check responde al instante y se revierte si SQLite falla. */
export function useSetHabitValue() {
  const queryClient = useQueryClient();
  const key = habitKeys.logs(toDateKey(new Date()));

  return useMutation({
    mutationFn: (log: HabitLog) => habitRepository.setValue(log.date, log.habitId, log.value),
    onMutate: async (log) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<HabitLog[]>(key);
      queryClient.setQueryData<HabitLog[]>(key, (old = []) => {
        const rest = old.filter((l) => !(l.date === log.date && l.habitId === log.habitId));
        return log.value > 0 ? [...rest, log] : rest;
      });
      return { previous };
    },
    onError: (_e, _log, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: habitKeys.all }),
  });
}

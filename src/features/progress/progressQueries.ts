import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { bodyRepository } from '@/data/repositories/bodyRepository';
import {
  bodyWarnings,
  checkIn,
  estimateExpenditure,
  pointsOf,
  trend,
  weeklyRate,
  WINDOW_DAYS,
  type BodyLog,
} from '@/domain/body/body';
import { addDays, toDateKey } from '@/domain/diary/dates';
import { useProfileStore } from '@/features/profile/useProfileStore';

export const bodyKeys = {
  all: ['body'] as const,
  logs: ['body', 'logs'] as const,
  expenditure: (today: string) => ['body', 'expenditure', today] as const,
};

export function useBodyLogs() {
  return useQuery({ queryKey: bodyKeys.logs, queryFn: () => bodyRepository.list(), staleTime: Infinity });
}

/** Tendencia y ritmo del peso, para Hoy y para Progreso. */
export function useWeightTrend() {
  const logs = useBodyLogs();
  const today = toDateKey(new Date());
  const data = useMemo(() => {
    const points = pointsOf(logs.data ?? [], 'weightKg');
    const line = trend(points);
    return { points, line, current: line.at(-1)?.value, rate: weeklyRate(points, today) };
  }, [logs.data, today]);
  return { ...data, logs, today };
}

/** Gasto medido y propuesta de objetivo. El diario cambia por su cuenta: se relee al abrir la pantalla. */
export function useCheckIn() {
  const profile = useProfileStore((s) => s.profile);
  const { current, rate, today } = useWeightTrend();
  const query = useQuery({
    queryKey: bodyKeys.expenditure(today),
    queryFn: () => bodyRepository.expenditureData(addDays(today, -WINDOW_DAYS), today),
    staleTime: 0,
  });
  return useMemo(() => {
    if (!profile || !query.data) return { profile, warnings: [] };
    const expenditure =
      profile.age < 18
        ? undefined
        : estimateExpenditure({ profile, weights: query.data.weights, intake: query.data.intake, today });
    return {
      profile,
      expenditure,
      proposal: expenditure && checkIn(profile, current, expenditure),
      warnings: bodyWarnings(profile, current, rate),
    };
  }, [profile, query.data, current, rate, today]);
}

export function useSaveBodyLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (log: BodyLog) => bodyRepository.save(log),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: bodyKeys.all }),
  });
}

export function useDeleteBodyLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => bodyRepository.remove(date),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: bodyKeys.all }),
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { foodRepository } from '@/data/repositories/foodRepository';
import { mealRepository } from '@/data/repositories/mealRepository';
import type { MealEntry } from '@/domain/diary/types';
import { foodKeys } from '@/features/foods/foodQueries';

export const diaryKeys = {
  all: ['diary'] as const,
  day: (date: string) => ['diary', 'day', date] as const,
  entry: (id: string) => ['diary', 'entry', id] as const,
};

/** Datos locales: siempre frescos al volver a la pantalla tras invalidar. */
export function useDiaryDay(date: string) {
  return useQuery({
    queryKey: diaryKeys.day(date),
    queryFn: () => mealRepository.listByDate(date),
    staleTime: Infinity,
  });
}

export function useMealEntry(id: string | undefined) {
  return useQuery({
    queryKey: diaryKeys.entry(id ?? ''),
    queryFn: () => mealRepository.getById(id!),
    enabled: !!id,
  });
}

export function useStoredFood(id: string | undefined) {
  return useQuery({
    queryKey: ['foods', 'byId', id ?? ''],
    queryFn: () => foodRepository.getById(id!),
    enabled: !!id,
  });
}

export function useRecentFoods() {
  return useQuery({ queryKey: [...foodKeys.all, 'recent-foods'], queryFn: () => foodRepository.listRecentFoods() });
}

export function useSaveMealEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entry: MealEntry) => {
      await mealRepository.save(entry);
      await foodRepository.markUsed(entry.foodId);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: [...foodKeys.all, 'recent-foods'] }),
      ]),
  });
}

export function useDeleteMealEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mealRepository.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
  });
}

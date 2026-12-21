import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { foodRepository } from '@/data/repositories/foodRepository';
import { mealRepository } from '@/data/repositories/mealRepository';
import { recipeRepository } from '@/data/repositories/recipeRepository';
import { duplicateEntries } from '@/domain/diary/diary';
import type { MealEntry, MealType } from '@/domain/diary/types';
import { foodKeys } from '@/features/foods/foodQueries';
import { recipeKeys } from '@/features/recipes/recipeQueries';
import { createId } from '@/lib/id';

export const diaryKeys = {
  all: ['diary'] as const,
  day: (date: string) => ['diary', 'day', date] as const,
  lastDates: (date: string) => ['diary', 'last-dates', date] as const,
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
      if (entry.foodId) await foodRepository.markUsed(entry.foodId);
      if (entry.recipeId) await recipeRepository.markUsed(entry.recipeId);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: [...foodKeys.all, 'recent-foods'] }),
        queryClient.invalidateQueries({ queryKey: recipeKeys.all }),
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

/** Último día anterior con registros, para cada comida: el origen de «copiar». */
export function useLastDates(date: string) {
  return useQuery({
    queryKey: diaryKeys.lastDates(date),
    queryFn: () => mealRepository.lastDatesBefore(date),
    staleTime: Infinity,
  });
}

interface CopyInput {
  from: string;
  to: string;
  /** Sin comida se copia el día entero. */
  meal?: MealType;
}

/** Copia una comida o un día; devuelve los ids creados para poder deshacerlo. */
export function useCopyMeals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ from, to, meal }: CopyInput) => {
      const source = (await mealRepository.listByDate(from)).filter((e) => !meal || e.meal === meal);
      const copies = duplicateEntries(source, { date: to, now: new Date(), newId: () => createId('m_') });
      await mealRepository.saveMany(copies);
      return copies.map((e) => e.id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
  });
}

export function useUndoCopy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: readonly string[]) => mealRepository.removeMany(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dietRepository } from '@/data/repositories/dietRepository';
import { foodRepository } from '@/data/repositories/foodRepository';
import { mealRepository } from '@/data/repositories/mealRepository';
import { recipeRepository } from '@/data/repositories/recipeRepository';
import { buildCatalog, buildDietPlan, dietTargets, resolveGoal } from '@/domain/diet/engine';
import { itemId, planEntries } from '@/domain/diet/plan';
import type { DietPlan, DietPrefs, PlanItem, SlotKey } from '@/domain/diet/types';
import type { MealType } from '@/domain/diary/types';
import type { UserProfile } from '@/domain/nutrition/types';
import { diaryKeys } from '@/features/diary/diaryQueries';
import { foodKeys } from '@/features/foods/foodQueries';
import { recipeKeys } from '@/features/recipes/recipeQueries';
import { createId } from '@/lib/id';

const dietKeys = {
  all: ['diet'] as const,
  state: ['diet', 'state'] as const,
  catalog: ['diet', 'catalog'] as const,
};

/** Preferencias y plan guardados. Se releen al entrar: una receta o un alimento pueden haber cambiado. */
export function useDietState() {
  return useQuery({
    queryKey: dietKeys.state,
    queryFn: async () => ({ prefs: await dietRepository.getPrefs(), plan: await dietRepository.getPlan() }),
    staleTime: 0,
  });
}

export function useDietCatalog() {
  return useQuery({
    queryKey: dietKeys.catalog,
    queryFn: async () => buildCatalog(await dietRepository.loadCatalog()),
    staleTime: 0,
  });
}

interface ProposeInput {
  profile: UserProfile;
  prefs: DietPrefs;
  previous: DietPlan | null;
}

/** Calcula y guarda una propuesta. Devuelve también lo que no se pudo respetar, para explicarlo. */
export function usePropose() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'diet' },
    mutationFn: async ({ profile, prefs, previous }: ProposeInput) => {
      const result = buildDietPlan({
        targets: dietTargets(profile, prefs),
        goal: resolveGoal(profile, prefs),
        prefs,
        catalog: buildCatalog(await dietRepository.loadCatalog()),
        previous,
      });
      await dietRepository.savePlan(result.plan);
      await dietRepository.savePrefs(prefs);
      return result;
    },
    onSuccess: ({ plan }, { prefs }) => queryClient.setQueryData(dietKeys.state, { prefs, plan }),
  });
}

/** Guarda un cambio puntual (fijar o sustituir) sin volver a calcular el resto. */
export function useUpdatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'diet' },
    mutationFn: async (change: (plan: DietPlan) => DietPlan) => {
      const plan = await dietRepository.getPlan();
      if (!plan) return;
      await dietRepository.savePlan(change(plan));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: dietKeys.state }),
  });
}

export const togglePin =
  (slot: SlotKey) =>
  (plan: DietPlan): DietPlan => ({
    meals: plan.meals.map((m) => (m.slot === slot ? { ...m, pinned: !m.pinned } : m)),
  });

export const replaceItem =
  (slot: SlotKey, id: string, next: PlanItem) =>
  (plan: DietPlan): DietPlan => ({
    meals: plan.meals.map((m) =>
      m.slot === slot ? { ...m, items: m.items.map((i) => (itemId(i) === id ? next : i)) } : m,
    ),
  });

export function usePinRecipe() {
  return useMutation({
    scope: { id: 'diet' },
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => recipeRepository.setPinned(id, pinned),
  });
}

export function usePinnedRecipes() {
  return useQuery({ queryKey: [...recipeKeys.all, 'pinned'], queryFn: () => recipeRepository.listPinned(), staleTime: 0 });
}

interface LogInput {
  groups: readonly { meal: MealType; items: readonly PlanItem[] }[];
  date: string;
}

/** Registra las comidas en el diario: todas o ninguna. */
export function useLogPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ groups, date }: LogInput) => {
      const entries = planEntries(groups, { date, now: new Date(), newId: () => createId('m_') });
      const items = groups.flatMap((g) => g.items);
      await dietRepository.ensureStored(items.flatMap((i) => (i.kind === 'food' ? [i.food] : [])));
      await mealRepository.saveMany(entries);
      for (const e of entries) {
        if (e.foodId) await foodRepository.markUsed(e.foodId);
        if (e.recipeId) await recipeRepository.markUsed(e.recipeId);
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: diaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: foodKeys.all }),
        queryClient.invalidateQueries({ queryKey: recipeKeys.all }),
      ]),
  });
}

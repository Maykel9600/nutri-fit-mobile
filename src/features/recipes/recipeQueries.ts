import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { recipeRepository } from '@/data/repositories/recipeRepository';
import type { Recipe } from '@/domain/recipes/recipes';

export const recipeKeys = {
  all: ['recipes'] as const,
  list: ['recipes', 'list'] as const,
  byId: (id: string) => ['recipes', 'byId', id] as const,
};

export function useRecipes(enabled = true) {
  return useQuery({ queryKey: recipeKeys.list, queryFn: () => recipeRepository.list(), enabled });
}

export function useRecipe(id: string | undefined) {
  return useQuery({
    queryKey: recipeKeys.byId(id ?? ''),
    queryFn: () => recipeRepository.getById(id!),
    enabled: !!id,
  });
}

export function useSaveRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recipe: Recipe) => recipeRepository.save(recipe),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recipeKeys.all }),
  });
}

export function useDeleteRecipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => recipeRepository.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recipeKeys.all }),
  });
}

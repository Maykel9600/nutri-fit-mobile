import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { NetworkError } from '@/data/api/http';
import { type DataOrigin, foodRepository, type SearchResult } from '@/data/repositories/foodRepository';
import { isBarcode, isSearchable, normalizeQuery } from '@/domain/foods/query';
import type { Food, StoredFood } from '@/domain/foods/types';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

export const SEARCH_DEBOUNCE_MS = 400;

export const foodKeys = {
  all: ['foods'] as const,
  search: (query: string) => ['foods', 'search', foodRepository.source, query] as const,
  favorites: ['foods', 'favorites'] as const,
  custom: ['foods', 'custom'] as const,
  recentQueries: ['foods', 'recent-queries', foodRepository.source] as const,
};

/** No reintentar si el problema es el límite de uso: reintentar lo empeora. */
const retryUnlessRateLimited = (failureCount: number, error: unknown) =>
  !(error instanceof NetworkError && error.status === 429) && failureCount < 1;

async function fetchPage(query: string, page: number, signal: AbortSignal): Promise<SearchResult> {
  if (isBarcode(query)) {
    const { food, origin } = await foodRepository.getByBarcode(query, signal);
    return { items: food ? [food] : [], hasMore: false, origin };
  }
  return foodRepository.search(query, page, signal);
}

export function useFoodSearch(rawQuery: string) {
  const query = useDebouncedValue(normalizeQuery(rawQuery), SEARCH_DEBOUNCE_MS);
  const enabled = isSearchable(query);
  const queryClient = useQueryClient();

  const result = useInfiniteQuery({
    queryKey: foodKeys.search(query),
    queryFn: async ({ pageParam, signal }) => {
      const page = await fetchPage(query, pageParam, signal);
      if (pageParam === 1 && page.origin === 'remote') {
        void queryClient.invalidateQueries({ queryKey: foodKeys.recentQueries });
      }
      return page;
    },
    initialPageParam: 1,
    getNextPageParam: (last, _all, lastPageParam) => (last.hasMore ? lastPageParam + 1 : undefined),
    enabled,
    retry: retryUnlessRateLimited,
    staleTime: 60_000,
    // Mientras llega la nueva búsqueda se siguen viendo los resultados anteriores (sin parpadeo).
    placeholderData: keepPreviousData,
  });

  // OFF puede repetir productos entre páginas: deduplicamos por id.
  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: StoredFood[] = [];
    for (const page of result.data?.pages ?? []) {
      for (const f of page.items) {
        if (!seen.has(f.id)) {
          seen.add(f.id);
          out.push(f);
        }
      }
    }
    return out;
  }, [result.data]);

  const origin: DataOrigin | undefined = result.data?.pages.at(-1)?.origin;

  return {
    ...result,
    query,
    enabled,
    isBarcode: isBarcode(query),
    /** La escritura va por delante de la búsqueda debounced. */
    isTyping: normalizeQuery(rawQuery) !== query,
    items,
    origin,
  };
}

export function useFavoriteFoods() {
  return useQuery({ queryKey: foodKeys.favorites, queryFn: () => foodRepository.listFavorites() });
}

export function useRecentQueries() {
  return useQuery({ queryKey: foodKeys.recentQueries, queryFn: () => foodRepository.listRecentQueries() });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => foodRepository.setFavorite(id, favorite),
    onSettled: () => queryClient.invalidateQueries({ queryKey: foodKeys.all }),
  });
}

export function useCustomFoods() {
  return useQuery({ queryKey: foodKeys.custom, queryFn: () => foodRepository.listCustom() });
}

/** Un alimento propio aparece en el buscador, en favoritos y dentro de las recetas: se refresca todo. */
function useInvalidateFoods() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: foodKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['recipes'] }),
    ]);
}

export function useSaveCustomFood() {
  const invalidate = useInvalidateFoods();
  return useMutation({ mutationFn: (food: Food) => foodRepository.saveCustom(food), onSuccess: invalidate });
}

export function useArchiveCustomFood() {
  const invalidate = useInvalidateFoods();
  return useMutation({ mutationFn: (id: string) => foodRepository.archiveCustom(id), onSuccess: invalidate });
}

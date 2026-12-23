import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fastRepository } from '@/data/repositories/fastRepository';

const fastKeys = { all: ['fasts'] as const, active: ['fasts', 'active'] as const, ended: ['fasts', 'ended'] as const };

export const useActiveFast = () =>
  useQuery({ queryKey: fastKeys.active, queryFn: () => fastRepository.getActive(), staleTime: Infinity });

export const useEndedFasts = () =>
  useQuery({ queryKey: fastKeys.ended, queryFn: () => fastRepository.listEnded(), staleTime: Infinity });

/** Cualquier cambio sobre los ayunos: se ejecuta y se releen todos. */
export function useFastAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: (repo: typeof fastRepository) => Promise<void>) => action(fastRepository),
    onSettled: () => queryClient.invalidateQueries({ queryKey: fastKeys.all }),
  });
}

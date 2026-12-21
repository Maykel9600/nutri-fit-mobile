import { sessionTitleFromGroups, type MuscleGroup } from '@/domain/workouts/workouts';

/** Nombre a mostrar: el que puso el usuario, o uno derivado de los grupos musculares. */
export function sessionDisplayName(s: { name: string; muscleGroups?: readonly MuscleGroup[] }): string {
  return s.name.trim() || sessionTitleFromGroups(s.muscleGroups ?? []) || 'Entreno';
}

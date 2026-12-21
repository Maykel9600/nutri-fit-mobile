import { type MuscleGroup, sessionGroups } from '@/domain/workouts/workouts';
import type { I18n } from '@/i18n/i18n';

/** Nombre a mostrar: el que puso el usuario, o uno derivado de los grupos musculares. */
export function sessionDisplayName(s: { name: string; muscleGroups?: readonly MuscleGroup[] }, t: I18n['t']): string {
  if (s.name.trim()) return s.name.trim();
  const groups = sessionGroups(s.muscleGroups ?? []);
  if (!groups) return t('nav.workout');
  return groups === 'fullBody' ? t('workout.fullBody') : groups.map((g) => t(`muscle.${g}`)).join(' · ');
}

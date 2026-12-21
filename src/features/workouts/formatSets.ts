import type { WorkoutSet } from '@/domain/workouts/workouts';
import type { I18n } from '@/i18n/i18n';

type SetValues = Pick<WorkoutSet, 'reps' | 'weightKg'>;

/** "60 kg × 8" o "12 reps" (peso corporal). */
export function formatSet(s: SetValues, { num }: I18n): string {
  return s.weightKg > 0 ? `${num(s.weightKg, 2)} kg × ${s.reps}` : `${s.reps} reps`;
}

/** Resumen compacto de la última vez: "3 × 8 · 60 kg" si todas iguales, si no "60×8, 62,5×6". */
export function formatSetsCompact(sets: readonly SetValues[], { num }: I18n): string {
  if (sets.length === 0) return '';
  const allSame = sets.every((s) => s.reps === sets[0].reps && s.weightKg === sets[0].weightKg);
  if (allSame) {
    const w = sets[0].weightKg > 0 ? ` · ${num(sets[0].weightKg, 2)} kg` : '';
    return `${sets.length} × ${sets[0].reps}${w}`;
  }
  return sets.map((s) => (s.weightKg > 0 ? `${num(s.weightKg, 2)}×${s.reps}` : `${s.reps}`)).join(', ');
}

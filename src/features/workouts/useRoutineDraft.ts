import { create } from 'zustand';

import { defaultTarget, type Routine, type RoutineExercise, stepTarget } from '@/domain/workouts/routines';
import type { MuscleGroup } from '@/domain/workouts/workouts';

interface RoutineDraftState {
  /** Ausente si la rutina es nueva. */
  id?: string;
  name: string;
  exercises: RoutineExercise[];
  start: (routine?: Partial<Routine>) => void;
  setName: (name: string) => void;
  add: (exerciseId: string, group: MuscleGroup) => void;
  remove: (exerciseId: string) => void;
  /** Mueve un ejercicio un puesto arriba (−1) o abajo (+1). */
  move: (exerciseId: string, delta: -1 | 1) => void;
  step: (exerciseId: string, field: 'sets' | 'repsMin' | 'repsMax', delta: number) => void;
}

/** Rutina en edición: vive fuera de la pantalla porque los ejercicios se eligen en otra. */
export const useRoutineDraft = create<RoutineDraftState>((set) => ({
  name: '',
  exercises: [],
  start: (r = {}) => set({ id: r.id, name: r.name ?? '', exercises: r.exercises ?? [] }),
  setName: (name) => set({ name }),
  add: (exerciseId, group) =>
    set((s) =>
      s.exercises.some((e) => e.exerciseId === exerciseId)
        ? s
        : { exercises: [...s.exercises, defaultTarget(exerciseId, group)] },
    ),
  remove: (exerciseId) => set((s) => ({ exercises: s.exercises.filter((e) => e.exerciseId !== exerciseId) })),
  move: (exerciseId, delta) =>
    set((s) => {
      const from = s.exercises.findIndex((e) => e.exerciseId === exerciseId);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= s.exercises.length) return s;
      const exercises = [...s.exercises];
      [exercises[from], exercises[to]] = [exercises[to], exercises[from]];
      return { exercises };
    }),
  step: (exerciseId, field, delta) =>
    set((s) => ({ exercises: s.exercises.map((e) => (e.exerciseId === exerciseId ? stepTarget(e, field, delta) : e)) })),
}));

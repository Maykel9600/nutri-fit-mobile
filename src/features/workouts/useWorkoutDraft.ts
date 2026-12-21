import { create } from 'zustand';

/**
 * Ejercicios añadidos a una sesión que aún no tienen series.
 * En la DB un ejercicio solo "existe" en la sesión a través de sus series; esto es estado de UI.
 */
interface WorkoutDraftState {
  pending: Record<string, string[]>;
  add: (sessionId: string, exerciseId: string) => void;
  remove: (sessionId: string, exerciseId: string) => void;
  clear: (sessionId: string) => void;
}

export const useWorkoutDraft = create<WorkoutDraftState>((set) => ({
  pending: {},
  add: (sessionId, exerciseId) =>
    set((s) => {
      const list = s.pending[sessionId] ?? [];
      return list.includes(exerciseId) ? s : { pending: { ...s.pending, [sessionId]: [...list, exerciseId] } };
    }),
  remove: (sessionId, exerciseId) =>
    set((s) => ({
      pending: { ...s.pending, [sessionId]: (s.pending[sessionId] ?? []).filter((id) => id !== exerciseId) },
    })),
  clear: (sessionId) =>
    set((s) => {
      const { [sessionId]: _removed, ...rest } = s.pending;
      return { pending: rest };
    }),
}));

const EMPTY: readonly string[] = [];

export const usePendingExercises = (sessionId: string) =>
  useWorkoutDraft((s) => s.pending[sessionId] ?? EMPTY);

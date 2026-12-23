import { create } from 'zustand';

/**
 * Ejercicios añadidos a una sesión que aún no tienen series.
 * En la DB un ejercicio solo "existe" en la sesión a través de sus series; esto es estado de UI.
 */
interface WorkoutDraftState {
  pending: Record<string, string[]>;
  /** Ejercicios de la rutina que hoy se han quitado de la sesión. */
  skipped: Record<string, string[]>;
  skip: (sessionId: string, exerciseId: string) => void;
  add: (sessionId: string, exerciseId: string) => void;
  remove: (sessionId: string, exerciseId: string) => void;
  clear: (sessionId: string) => void;
}

export const useWorkoutDraft = create<WorkoutDraftState>((set) => ({
  pending: {},
  skipped: {},
  skip: (sessionId, exerciseId) =>
    set((s) => ({ skipped: { ...s.skipped, [sessionId]: [...(s.skipped[sessionId] ?? []), exerciseId] } })),
  add: (sessionId, exerciseId) =>
    set((s) => {
      const list = s.pending[sessionId] ?? [];
      // Volver a añadir uno de la rutina que se había quitado lo recupera.
      const skipped = { ...s.skipped, [sessionId]: (s.skipped[sessionId] ?? []).filter((id) => id !== exerciseId) };
      return list.includes(exerciseId)
        ? { skipped }
        : { skipped, pending: { ...s.pending, [sessionId]: [...list, exerciseId] } };
    }),
  remove: (sessionId, exerciseId) =>
    set((s) => ({
      pending: { ...s.pending, [sessionId]: (s.pending[sessionId] ?? []).filter((id) => id !== exerciseId) },
    })),
  clear: (sessionId) =>
    set((s) => {
      const { [sessionId]: _removed, ...rest } = s.pending;
      const { [sessionId]: _skipped, ...skipped } = s.skipped;
      return { pending: rest, skipped };
    }),
}));

const EMPTY: readonly string[] = [];

export const usePendingExercises = (sessionId: string) =>
  useWorkoutDraft((s) => s.pending[sessionId] ?? EMPTY);

export const useSkippedExercises = (sessionId: string) =>
  useWorkoutDraft((s) => s.skipped[sessionId] ?? EMPTY);

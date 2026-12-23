import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { habitRepository } from '@/data/repositories/habitRepository';
import { routineRepository } from '@/data/repositories/routineRepository';
import { workoutRepository, type HistorySet } from '@/data/repositories/workoutRepository';
import { recordsByExercise, type ExerciseRecord, type MuscleGroup } from '@/domain/workouts/workouts';
import type { Routine } from '@/domain/workouts/routines';
import { habitKeys } from '@/features/habits/habitQueries';

export const workoutKeys = {
  all: ['workouts'] as const,
  exercises: ['workouts', 'exercises'] as const,
  history: ['workouts', 'history'] as const,
  active: ['workouts', 'active'] as const,
  routines: ['workouts', 'routines'] as const,
  weeklySets: (from: string, to: string) => ['workouts', 'weekly-sets', from, to] as const,
  exerciseSets: (id: string) => ['workouts', 'exercise-sets', id] as const,
  session: (id: string) => ['workouts', 'session', id] as const,
  previous: (sessionId: string, exerciseIds: readonly string[]) =>
    ['workouts', 'previous', sessionId, [...exerciseIds].sort().join(',')] as const,
};

const WORKOUT_HABIT_ID = 'workout';

// Datos locales: solo cambian por nuestras propias mutaciones, que invalidan la caché.
const local = { staleTime: Infinity } as const;

export function useExercises() {
  return useQuery({ queryKey: workoutKeys.exercises, queryFn: () => workoutRepository.listExercises(), ...local });
}

export function useWorkoutHistory() {
  return useQuery({ queryKey: workoutKeys.history, queryFn: () => workoutRepository.listSessions(), ...local });
}

export function useActiveWorkout() {
  return useQuery({ queryKey: workoutKeys.active, queryFn: () => workoutRepository.getActiveSession(), ...local });
}

export function useWorkoutSession(id: string | undefined) {
  return useQuery({
    queryKey: workoutKeys.session(id ?? ''),
    queryFn: () => workoutRepository.getSession(id!),
    enabled: !!id,
    ...local,
  });
}

export interface PreviousPerformance {
  /** Series de la última sesión completada en la que se hizo cada ejercicio. */
  lastTime: Map<string, { date: string; sets: HistorySet[] }>;
  records: Map<string, ExerciseRecord>;
}

/** "La última vez" y récords previos de los ejercicios de una sesión (sin contar esa sesión). */
export function usePreviousPerformance(sessionId: string, exerciseIds: readonly string[]) {
  const query = useQuery({
    queryKey: workoutKeys.previous(sessionId, exerciseIds),
    queryFn: () => workoutRepository.historyFor(exerciseIds, sessionId),
    enabled: exerciseIds.length > 0,
    ...local,
  });

  const data = useMemo<PreviousPerformance>(() => {
    const history = query.data ?? [];
    const lastTime = new Map<string, { date: string; sets: HistorySet[] }>();
    for (const s of history) {
      const entry = lastTime.get(s.exerciseId);
      if (!entry) lastTime.set(s.exerciseId, { date: s.date, sets: [s] });
      // Ordenado por fecha desc: solo acumulamos las series de la sesión más reciente.
      else if (entry.sets[0].sessionId === s.sessionId) entry.sets.push(s);
    }
    return { lastTime, records: recordsByExercise(history) };
  }, [query.data]);

  return { ...data, isPending: query.isPending && exerciseIds.length > 0 };
}

function useInvalidateWorkouts() {
  const queryClient = useQueryClient();
  return (alsoHabits = false) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: workoutKeys.all }),
      alsoHabits ? queryClient.invalidateQueries({ queryKey: habitKeys.all }) : undefined,
    ]);
}

export function useRoutines() {
  return useQuery({ queryKey: workoutKeys.routines, queryFn: () => routineRepository.list(), ...local });
}

export function useWeeklySets(from: string, to: string) {
  return useQuery({
    queryKey: workoutKeys.weeklySets(from, to),
    queryFn: () => workoutRepository.setsByMuscle(from, to),
    ...local,
  });
}

export function useExerciseSets(id: string) {
  return useQuery({
    queryKey: workoutKeys.exerciseSets(id),
    queryFn: () => workoutRepository.exerciseSets(id),
    ...local,
  });
}

export function useSaveRoutine() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({ mutationFn: (r: Routine) => routineRepository.save(r), onSuccess: () => invalidate() });
}

export function useDeleteRoutine() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({ mutationFn: (id: string) => routineRepository.remove(id), onSuccess: () => invalidate() });
}

export function useStartRoutine() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: ({ date, routine }: { date: string; routine: Routine }) =>
      workoutRepository.createFromRoutine(date, routine),
    onSuccess: () => invalidate(),
  });
}

export function useStartWorkout() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: ({ date, copyFromId }: { date: string; copyFromId?: string }) =>
      workoutRepository.createSession(date, copyFromId),
    onSuccess: () => invalidate(),
  });
}

export function useAddSet() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: (v: { sessionId: string; exerciseId: string; reps: number; weightKg: number }) =>
      workoutRepository.addSet(v.sessionId, v.exerciseId, v.reps, v.weightKg),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteSet() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: (id: string) => workoutRepository.deleteSet(id),
    onSuccess: () => invalidate(),
  });
}

export function useRenameWorkout() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => workoutRepository.renameSession(id, name),
    onSuccess: () => invalidate(),
  });
}

/** Termina la sesión y marca el hábito "Entreno completado" de ese día. */
export function useFinishWorkout() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async ({ id, date, name }: { id: string; date: string; name: string }) => {
      await workoutRepository.finishSession(id, name);
      await habitRepository.setValue(date, WORKOUT_HABIT_ID, 1);
    },
    onSuccess: () => invalidate(true),
  });
}

/** Borra la sesión; si era el único entreno completado del día, desmarca el hábito. */
export function useDeleteWorkout() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async (id: string) => {
      const deleted = await workoutRepository.deleteSession(id);
      if (deleted?.completed && !(await workoutRepository.hasCompletedOn(deleted.date))) {
        await habitRepository.setValue(deleted.date, WORKOUT_HABIT_ID, 0);
      }
    },
    onSuccess: () => invalidate(true),
  });
}

export function useCreateExercise() {
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: ({ name, muscleGroup }: { name: string; muscleGroup: MuscleGroup }) =>
      workoutRepository.createExercise(name, muscleGroup),
    onSuccess: () => invalidate(),
  });
}

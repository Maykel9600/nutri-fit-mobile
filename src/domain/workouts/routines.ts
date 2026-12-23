/** Rutinas, doble progresión y volumen semanal. TypeScript puro. */
import { msg, type Msg } from '@/domain/message';

import { estimate1RM, MUSCLE_GROUPS, type MuscleGroup, type WorkoutSet } from './workouts';

export interface RoutineExercise {
  exerciseId: string;
  sets: number;
  /** Rango de repeticiones; en cardio, minutos. */
  repsMin: number;
  repsMax: number;
}

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
}

export const ROUTINE_LIMITS = { nameMax: 40, exercises: 20, setsMin: 1, setsMax: 10, repsMin: 1, repsMax: 100 } as const;

export const defaultTarget = (exerciseId: string, group: MuscleGroup): RoutineExercise =>
  group === 'cardio'
    ? { exerciseId, sets: 1, repsMin: 20, repsMax: 30 }
    : { exerciseId, sets: 3, repsMin: 8, repsMax: 12 };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Ajusta un valor con los botones −/+ sin que el rango se cruce. */
export function stepTarget(e: RoutineExercise, field: 'sets' | 'repsMin' | 'repsMax', delta: number): RoutineExercise {
  if (field === 'sets') return { ...e, sets: clamp(e.sets + delta, ROUTINE_LIMITS.setsMin, ROUTINE_LIMITS.setsMax) };
  const value = clamp(e[field] + delta, ROUTINE_LIMITS.repsMin, ROUTINE_LIMITS.repsMax);
  return field === 'repsMin'
    ? { ...e, repsMin: value, repsMax: Math.max(value, e.repsMax) }
    : { ...e, repsMax: value, repsMin: Math.min(value, e.repsMin) };
}

export function validateRoutine(r: Pick<Routine, 'name' | 'exercises'>): { name?: Msg; exercises?: Msg } {
  const name = r.name.trim();
  return {
    ...(!name
      ? { name: msg('error.required') }
      : name.length > ROUTINE_LIMITS.nameMax
        ? { name: msg('error.maxChars', { max: ROUTINE_LIMITS.nameMax }) }
        : {}),
    ...(r.exercises.length === 0
      ? { exercises: msg('routine.error.empty') }
      : r.exercises.length > ROUTINE_LIMITS.exercises
        ? { exercises: msg('routine.error.tooMany', { max: ROUTINE_LIMITS.exercises }) }
        : {}),
  };
}

// ---------------------------------------------------------------------------
// Plantillas
// ---------------------------------------------------------------------------

export const TEMPLATES = ['fullA', 'fullB', 'push', 'pull', 'legs'] as const;
export type TemplateKey = (typeof TEMPLATES)[number];

const ex = (id: string, sets: number, repsMin: number, repsMax: number): RoutineExercise => ({
  exerciseId: `ex-${id}`,
  sets,
  repsMin,
  repsMax,
});

/** Puntos de partida con ejercicios del catálogo; al usarlos se copian y se pueden editar. */
export const TEMPLATE_EXERCISES: Record<TemplateKey, RoutineExercise[]> = {
  fullA: [ex('squat', 3, 6, 10), ex('bench', 3, 6, 10), ex('row', 3, 8, 12), ex('lateral-raise', 2, 12, 15), ex('crunch', 2, 10, 15)],
  fullB: [ex('rdl', 3, 8, 12), ex('ohp', 3, 6, 10), ex('lat-pulldown', 3, 8, 12), ex('leg-press', 2, 10, 15), ex('curl', 2, 10, 15)],
  push: [ex('bench', 4, 6, 10), ex('incline-db', 3, 8, 12), ex('ohp', 3, 8, 12), ex('lateral-raise', 3, 12, 15), ex('triceps', 3, 10, 15)],
  pull: [ex('lat-pulldown', 4, 8, 12), ex('row', 3, 8, 12), ex('seated-row', 3, 10, 12), ex('face-pull', 3, 12, 15), ex('curl', 3, 10, 15)],
  legs: [ex('squat', 4, 6, 10), ex('rdl', 3, 8, 12), ex('leg-press', 3, 10, 15), ex('leg-curl', 3, 10, 15), ex('calf', 3, 12, 15)],
};

// ---------------------------------------------------------------------------
// Progresión
// ---------------------------------------------------------------------------

type SetValues = Pick<WorkoutSet, 'reps' | 'weightKg'>;

export interface Progression extends SetValues {
  reason: Msg;
}

/** Salto habitual entre discos; con cargas pequeñas 2,5 kg sería demasiado. */
const increment = (weightKg: number, group: MuscleGroup) => (weightKg < 10 ? 1 : group === 'legs' ? 5 : 2.5);

/**
 * Doble progresión: primero más repeticiones dentro del rango y, cuando todas las series llegan
 * arriba, más peso empezando de nuevo por abajo. Es una sugerencia: la serie se puede cambiar.
 */
export function suggestProgression(
  target: Pick<RoutineExercise, 'sets' | 'repsMin' | 'repsMax'>,
  lastTime: readonly SetValues[],
  group: MuscleGroup,
): Progression | undefined {
  if (group === 'cardio' || lastTime.length === 0) return undefined;
  const weightKg = Math.max(...lastTime.map((s) => s.weightKg));
  const top = lastTime.filter((s) => s.weightKg === weightKg);
  const best = Math.max(...top.map((s) => s.reps));
  const complete = top.length >= target.sets && top.every((s) => s.reps >= target.repsMax);

  if (complete) {
    return weightKg > 0
      ? { weightKg: weightKg + increment(weightKg, group), reps: target.repsMin, reason: msg('routine.why.weight') }
      : { weightKg: 0, reps: Math.min(ROUTINE_LIMITS.repsMax, best + 1), reason: msg('routine.why.reps') };
  }
  if (best >= target.repsMax) return { weightKg, reps: target.repsMax, reason: msg('routine.why.allSets', { n: target.repsMax }) };
  if (best < target.repsMin) return { weightKg, reps: target.repsMin, reason: msg('routine.why.hold') };
  return { weightKg, reps: best + 1, reason: msg('routine.why.reps') };
}

// ---------------------------------------------------------------------------
// Volumen y evolución
// ---------------------------------------------------------------------------

/** Intervalo orientativo de series por músculo y semana para ganar masa. */
export const WEEKLY_SETS = { min: 10, max: 20 } as const;

export const strengthGroups = MUSCLE_GROUPS.filter((g) => g !== 'cardio');

export interface HistoryPoint {
  date: string;
  sessionId: string;
  best1RM: number;
  maxWeightKg: number;
  maxReps: number;
  volumeKg: number;
  sets: SetValues[];
}

/** Una entrada por sesión, de la más antigua a la más reciente. */
export function exerciseHistory(sets: readonly (SetValues & { date: string; sessionId: string })[]): HistoryPoint[] {
  const sessions = new Map<string, HistoryPoint>();
  for (const s of sets) {
    const p = sessions.get(s.sessionId) ?? {
      date: s.date,
      sessionId: s.sessionId,
      best1RM: 0,
      maxWeightKg: 0,
      maxReps: 0,
      volumeKg: 0,
      sets: [],
    };
    p.best1RM = Math.max(p.best1RM, estimate1RM(s));
    p.maxWeightKg = Math.max(p.maxWeightKg, s.weightKg);
    p.maxReps = Math.max(p.maxReps, s.reps);
    p.volumeKg += s.reps * s.weightKg;
    p.sets.push({ reps: s.reps, weightKg: s.weightKg });
    sessions.set(s.sessionId, p);
  }
  return [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** `62` → `1:02`. */
export const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;

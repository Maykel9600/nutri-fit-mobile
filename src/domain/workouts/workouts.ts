/**
 * Reglas del tracker de entrenamientos. TypeScript puro: sin React ni SQLite.
 */

import { msg, type Msg } from '@/domain/message';
import { type DecimalSeparator, parseDecimal } from '@/domain/numbers';

export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio';

export const MUSCLE_GROUPS: readonly MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio'];

export const isMuscleGroup = (v: unknown): v is MuscleGroup => MUSCLE_GROUPS.some((g) => g === v);

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  isCustom: boolean;
}

export interface WorkoutSet {
  id: string;
  sessionId: string;
  exerciseId: string;
  setIndex: number;
  reps: number;
  weightKg: number;
}

export interface WorkoutSession {
  id: string;
  date: string;
  name: string;
  completed: boolean;
  startedAt: string;
  finishedAt?: string;
  routineId?: string;
}

/** Serie con el nombre del ejercicio ya resuelto (lo que pinta la UI). */
export interface SetWithExercise extends WorkoutSet {
  exerciseName: string;
  muscleGroup: MuscleGroup;
}

// ---------------------------------------------------------------------------
// Validación de entrada
// ---------------------------------------------------------------------------

export const LIMITS = { reps: { min: 1, max: 100 }, weightKg: { min: 0, max: 500 } } as const;

export type ParseResult = { ok: true; value: number } | { ok: false; error: Msg };

/** Repeticiones enteras 1–100. */
export function parseReps(raw: string): ParseResult {
  if (!raw.trim()) return { ok: false, error: msg('workout.error.repsRequired') };
  const n = parseDecimal(raw);
  if (n === null || !Number.isInteger(n)) return { ok: false, error: msg('workout.error.repsInteger') };
  if (n < LIMITS.reps.min || n > LIMITS.reps.max) return { ok: false, error: msg('workout.error.repsRange') };
  return { ok: true, value: n };
}

/** Peso 0–500 kg (0 = peso corporal), coma decimal, redondeado a 0,25 kg. */
export function parseWeight(raw: string, decimal: DecimalSeparator = ','): ParseResult {
  if (!raw.trim()) return { ok: true, value: 0 };
  const n = parseDecimal(raw, decimal);
  if (n === null) return { ok: false, error: msg('workout.error.weight') };
  if (n < LIMITS.weightKg.min || n > LIMITS.weightKg.max) return { ok: false, error: msg('workout.error.weightRange') };
  return { ok: true, value: Math.round(n * 4) / 4 };
}

// ---------------------------------------------------------------------------
// Métricas
// ---------------------------------------------------------------------------

export const setVolume = (s: Pick<WorkoutSet, 'reps' | 'weightKg'>) => s.reps * s.weightKg;

/**
 * 1RM estimado con la fórmula de Epley. Con más de 12 repeticiones la estimación pierde fiabilidad,
 * así que se usa solo para comparar récords, nunca como recomendación de carga.
 */
export function estimate1RM(s: Pick<WorkoutSet, 'reps' | 'weightKg'>): number {
  if (s.weightKg <= 0) return 0;
  if (s.reps === 1) return s.weightKg;
  return Math.round(s.weightKg * (1 + s.reps / 30) * 10) / 10;
}

export interface ExerciseBlock<T extends WorkoutSet = WorkoutSet> {
  exerciseId: string;
  sets: T[];
}

/** Agrupa por ejercicio respetando el orden en que se empezó cada uno. */
export function groupByExercise<T extends WorkoutSet>(sets: readonly T[]): ExerciseBlock<T>[] {
  const blocks = new Map<string, T[]>();
  for (const s of sets) {
    const list = blocks.get(s.exerciseId) ?? [];
    list.push(s);
    blocks.set(s.exerciseId, list);
  }
  return [...blocks].map(([exerciseId, list]) => ({
    exerciseId,
    sets: [...list].sort((a, b) => a.setIndex - b.setIndex),
  }));
}

export interface SessionSummary {
  exercises: number;
  sets: number;
  reps: number;
  volumeKg: number;
  durationMin?: number;
}

export function summarizeSession(
  sets: readonly WorkoutSet[],
  session?: Pick<WorkoutSession, 'startedAt' | 'finishedAt'>,
): SessionSummary {
  const exercises = new Set(sets.map((s) => s.exerciseId)).size;
  return {
    exercises,
    sets: sets.length,
    reps: sets.reduce((a, s) => a + s.reps, 0),
    volumeKg: Math.round(sets.reduce((a, s) => a + setVolume(s), 0)),
    durationMin: session ? durationMinutes(session.startedAt, session.finishedAt) : undefined,
  };
}

/** Minutos entre inicio y fin; descarta duraciones absurdas (> 6 h: sesión olvidada abierta). */
export function durationMinutes(startedAt: string, finishedAt?: string): number | undefined {
  if (!finishedAt) return undefined;
  const ms = Date.parse(finishedAt) - Date.parse(startedAt);
  if (!Number.isFinite(ms) || ms < 0 || ms > 6 * 3600_000) return undefined;
  return Math.max(1, Math.round(ms / 60_000));
}

// ---------------------------------------------------------------------------
// Récords y referencias
// ---------------------------------------------------------------------------

export interface ExerciseRecord {
  best1RM: number;
  maxWeightKg: number;
}

/** Mejor marca por ejercicio a partir de un historial de series. */
export function recordsByExercise(history: readonly WorkoutSet[]): Map<string, ExerciseRecord> {
  const records = new Map<string, ExerciseRecord>();
  for (const s of history) {
    const prev = records.get(s.exerciseId) ?? { best1RM: 0, maxWeightKg: 0 };
    records.set(s.exerciseId, {
      best1RM: Math.max(prev.best1RM, estimate1RM(s)),
      maxWeightKg: Math.max(prev.maxWeightKg, s.weightKg),
    });
  }
  return records;
}

/**
 * Ids de las series de la sesión que baten el récord previo (1RM estimado).
 * Solo cuenta la mejor serie de cada ejercicio, y nunca en un ejercicio sin historial previo
 * (la primera vez no es un récord, es el punto de partida).
 */
export function personalRecordSetIds(
  sessionSets: readonly WorkoutSet[],
  previous: ReadonlyMap<string, ExerciseRecord>,
): Set<string> {
  const ids = new Set<string>();
  for (const block of groupByExercise(sessionSets)) {
    const prev = previous.get(block.exerciseId);
    if (!prev || prev.best1RM <= 0) continue;
    let best: WorkoutSet | undefined;
    for (const s of block.sets) if (!best || estimate1RM(s) > estimate1RM(best)) best = s;
    if (best && estimate1RM(best) > prev.best1RM) ids.add(best.id);
  }
  return ids;
}

type SetValues = Pick<WorkoutSet, 'reps' | 'weightKg'>;

/**
 * Valores para precargar la siguiente serie:
 * - sin series hoy, la primera de la última vez;
 * - si hoy se está repitiendo lo de la última vez, la serie equivalente de entonces (60×8, 60×8, 60×7…);
 * - si hoy se han cambiado los valores, los de la última serie registrada.
 */
export function suggestNextSet(currentSets: readonly SetValues[], lastTime: readonly SetValues[]): SetValues | undefined {
  const last = currentSets.at(-1);
  const n = currentSets.length;
  const before = lastTime[n - 1];
  const following = lastTime[n];
  const repeating = !last || (before && before.reps === last.reps && before.weightKg === last.weightKg);
  const source = repeating && following ? following : (last ?? undefined);
  return source ? { reps: source.reps, weightKg: source.weightKg } : undefined;
}

/** Más de tres grupos es un entreno de cuerpo completo; sin series no hay grupos. */
export function sessionGroups(groups: readonly MuscleGroup[]): MuscleGroup[] | 'fullBody' | undefined {
  const unique = [...new Set(groups)];
  if (unique.length === 0) return undefined;
  return unique.length > 3 ? 'fullBody' : unique;
}

/** Normaliza un nombre de ejercicio para evitar duplicados ("press banca" ≈ "Press  Banca"). */
export function normalizeExerciseName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function validateExerciseName(raw: string, existing: readonly Pick<Exercise, 'name'>[]): Msg | undefined {
  const name = normalizeExerciseName(raw);
  if (name.length < 3) return msg('error.minChars', { min: 3 });
  if (name.length > 60) return msg('error.maxChars', { max: 60 });
  const key = name.toLowerCase();
  if (existing.some((e) => e.name.toLowerCase() === key)) return msg('workout.error.duplicate');
  return undefined;
}

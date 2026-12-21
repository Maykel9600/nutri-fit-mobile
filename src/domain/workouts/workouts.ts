/**
 * Reglas del tracker de entrenamientos. TypeScript puro: sin React ni SQLite.
 */

export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio';

export const MUSCLE_GROUPS: readonly { value: MuscleGroup; label: string }[] = [
  { value: 'chest', label: 'Pecho' },
  { value: 'back', label: 'Espalda' },
  { value: 'legs', label: 'Pierna' },
  { value: 'shoulders', label: 'Hombro' },
  { value: 'arms', label: 'Brazos' },
  { value: 'core', label: 'Core' },
  { value: 'cardio', label: 'Cardio' },
];

export const isMuscleGroup = (v: unknown): v is MuscleGroup => MUSCLE_GROUPS.some((g) => g.value === v);
export const muscleLabel = (g: MuscleGroup) => MUSCLE_GROUPS.find((m) => m.value === g)?.label ?? g;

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

export type ParseResult = { ok: true; value: number } | { ok: false; error: string };

const toNumber = (raw: string) => Number(raw.trim().replace(',', '.'));

/** Repeticiones enteras 1–100. */
export function parseReps(raw: string): ParseResult {
  if (!raw.trim()) return { ok: false, error: 'Indica las repeticiones' };
  const n = toNumber(raw);
  if (!Number.isInteger(n)) return { ok: false, error: 'Repeticiones: número entero' };
  if (n < LIMITS.reps.min || n > LIMITS.reps.max) return { ok: false, error: 'Entre 1 y 100 repeticiones' };
  return { ok: true, value: n };
}

/** Peso 0–500 kg (0 = peso corporal), coma decimal, redondeado a 0,25 kg. */
export function parseWeight(raw: string): ParseResult {
  if (!raw.trim()) return { ok: true, value: 0 };
  const n = toNumber(raw);
  if (!Number.isFinite(n)) return { ok: false, error: 'Peso no válido' };
  if (n < LIMITS.weightKg.min || n > LIMITS.weightKg.max) return { ok: false, error: 'Entre 0 y 500 kg' };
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

/** Valores para precargar la siguiente serie: la última de la sesión o, si no hay, la de la última vez. */
export function suggestNextSet(
  currentSets: readonly WorkoutSet[],
  lastTime: readonly WorkoutSet[],
): { reps: number; weightKg: number } | undefined {
  const source = currentSets.at(-1) ?? lastTime[Math.min(currentSets.length, lastTime.length - 1)];
  return source ? { reps: source.reps, weightKg: source.weightKg } : undefined;
}

const fmtKg = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

/** "60 kg × 8" o "× 12" (peso corporal). */
export function formatSet(s: Pick<WorkoutSet, 'reps' | 'weightKg'>): string {
  return s.weightKg > 0 ? `${fmtKg(s.weightKg)} kg × ${s.reps}` : `${s.reps} reps`;
}

/** Resumen compacto de la última vez: "3 × 8 · 60 kg" si todas iguales, si no "60×8, 62,5×6". */
export function formatSetsCompact(sets: readonly Pick<WorkoutSet, 'reps' | 'weightKg'>[]): string {
  if (sets.length === 0) return '';
  const allSame = sets.every((s) => s.reps === sets[0].reps && s.weightKg === sets[0].weightKg);
  if (allSame) {
    const w = sets[0].weightKg > 0 ? ` · ${fmtKg(sets[0].weightKg)} kg` : '';
    return `${sets.length} × ${sets[0].reps}${w}`;
  }
  return sets.map((s) => (s.weightKg > 0 ? `${fmtKg(s.weightKg)}×${s.reps}` : `${s.reps}`)).join(', ');
}

/** Nombre por defecto a partir de los grupos trabajados: "Pecho · Brazos". */
export function sessionTitleFromGroups(groups: readonly MuscleGroup[]): string | undefined {
  const unique = [...new Set(groups)];
  if (unique.length === 0) return undefined;
  if (unique.length > 3) return 'Cuerpo completo';
  return unique.map(muscleLabel).join(' · ');
}

/** Normaliza un nombre de ejercicio para evitar duplicados ("press banca" ≈ "Press  Banca"). */
export function normalizeExerciseName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function validateExerciseName(raw: string, existing: readonly Pick<Exercise, 'name'>[]): string | undefined {
  const name = normalizeExerciseName(raw);
  if (name.length < 3) return 'Mínimo 3 caracteres';
  if (name.length > 60) return 'Máximo 60 caracteres';
  const key = name.toLocaleLowerCase('es-ES');
  if (existing.some((e) => e.name.toLocaleLowerCase('es-ES') === key)) return 'Ya existe un ejercicio con ese nombre';
  return undefined;
}

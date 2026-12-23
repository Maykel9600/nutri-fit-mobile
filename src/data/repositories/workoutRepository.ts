import { getDb } from '@/data/db/client';
import {
  isMuscleGroup,
  type Exercise,
  type MuscleGroup,
  type SetWithExercise,
  type WorkoutSession,
} from '@/domain/workouts/workouts';
import { createId } from '@/lib/id';

interface SessionRow {
  id: string;
  date: string;
  name: string;
  completed: number;
  started_at: string | null;
  finished_at: string | null;
  routine_id: string | null;
  created_at: string;
}

interface SetRow {
  id: string;
  session_id: string;
  exercise_id: string;
  set_index: number;
  reps: number;
  weight_kg: number;
  exercise_name: string;
  muscle_group: string;
}

const SESSION_COLUMNS = 'id, date, name, completed, started_at, finished_at, created_at, routine_id';

const toSession = (r: SessionRow): WorkoutSession => ({
  id: r.id,
  date: r.date,
  name: r.name,
  completed: r.completed === 1,
  startedAt: r.started_at ?? r.created_at,
  finishedAt: r.finished_at ?? undefined,
  routineId: r.routine_id ?? undefined,
});

const toSet = (r: SetRow): SetWithExercise => ({
  id: r.id,
  sessionId: r.session_id,
  exerciseId: r.exercise_id,
  setIndex: r.set_index,
  reps: r.reps,
  weightKg: r.weight_kg,
  exerciseName: r.exercise_name,
  muscleGroup: isMuscleGroup(r.muscle_group) ? r.muscle_group : 'core',
});

const SET_SELECT = `SELECT w.id, w.session_id, w.exercise_id, w.set_index, w.reps, w.weight_kg,
  e.name AS exercise_name, e.muscle_group
  FROM workout_sets w JOIN exercises e ON e.id = w.exercise_id`;

export interface SessionListItem extends WorkoutSession {
  exercises: number;
  sets: number;
  volumeKg: number;
  muscleGroups: MuscleGroup[];
}

/** Serie del historial con la fecha de su sesión (para "la última vez" y récords). */
export interface HistorySet extends SetWithExercise {
  date: string;
}

export interface WorkoutRepository {
  listExercises(): Promise<Exercise[]>;
  createExercise(name: string, muscleGroup: MuscleGroup): Promise<Exercise>;

  listSessions(limit?: number): Promise<SessionListItem[]>;
  getSession(id: string): Promise<{ session: WorkoutSession; sets: SetWithExercise[] } | null>;
  /** Sesión sin terminar más reciente (solo se permite una en curso). */
  getActiveSession(): Promise<WorkoutSession | null>;
  /** Crea una sesión; con `copyFromId` precarga las series de otra como punto de partida. */
  createSession(date: string, copyFromId?: string): Promise<string>;
  /** Sesión vacía ligada a una rutina: sus ejercicios salen como pendientes. */
  createFromRoutine(date: string, routine: { id: string; name: string }): Promise<string>;
  /** Series completadas por grupo muscular entre dos fechas (incluidas). */
  setsByMuscle(from: string, to: string): Promise<Partial<Record<MuscleGroup, number>>>;
  /** Todas las series completadas de un ejercicio, de la más antigua a la más reciente. */
  exerciseSets(exerciseId: string): Promise<HistorySet[]>;
  renameSession(id: string, name: string): Promise<void>;
  finishSession(id: string, name: string): Promise<void>;
  deleteSession(id: string): Promise<WorkoutSession | null>;
  /** ¿Queda alguna sesión completada ese día? (para sincronizar el hábito "Entreno"). */
  hasCompletedOn(date: string): Promise<boolean>;

  addSet(sessionId: string, exerciseId: string, reps: number, weightKg: number): Promise<void>;
  deleteSet(id: string): Promise<void>;

  /** Entrenos completados y volumen por día entre dos fechas (incluidas). */
  dailyTotals(from: string, to: string): Promise<{ date: string; workouts: number; volumeKg: number }[]>;

  /**
   * Series de sesiones COMPLETADAS de esos ejercicios ANTERIORES a `sessionId`, más recientes
   * primero. Así «la última vez» y los récords de un entreno pasado no miran al futuro.
   */
  historyFor(exerciseIds: readonly string[], sessionId: string): Promise<HistorySet[]>;
}

export const workoutRepository: WorkoutRepository = {
  async listExercises() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ id: string; name: string; muscle_group: string; is_custom: number }>(
      'SELECT id, name, muscle_group, is_custom FROM exercises ORDER BY name COLLATE NOCASE',
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      muscleGroup: isMuscleGroup(r.muscle_group) ? r.muscle_group : 'core',
      isCustom: r.is_custom === 1,
    }));
  },

  async createExercise(name, muscleGroup) {
    const db = await getDb();
    const exercise: Exercise = { id: createId('ex-'), name, muscleGroup, isCustom: true };
    await db.runAsync('INSERT INTO exercises (id, name, muscle_group, is_custom) VALUES (?, ?, ?, 1)', [
      exercise.id,
      name,
      muscleGroup,
    ]);
    return exercise;
  },

  async listSessions(limit = 50) {
    const db = await getDb();
    const rows = await db.getAllAsync<
      SessionRow & { sets: number; exercises: number; volume: number; groups: string | null }
    >(
      `SELECT s.id, s.date, s.name, s.completed, s.started_at, s.finished_at, s.created_at, s.routine_id,
         COUNT(w.id) AS sets,
         COUNT(DISTINCT w.exercise_id) AS exercises,
         COALESCE(SUM(w.reps * w.weight_kg), 0) AS volume,
         GROUP_CONCAT(DISTINCT e.muscle_group) AS groups
       FROM workout_sessions s
       LEFT JOIN workout_sets w ON w.session_id = s.id
       LEFT JOIN exercises e ON e.id = w.exercise_id
       GROUP BY s.id
       ORDER BY s.date DESC, s.created_at DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({
      ...toSession(r),
      sets: r.sets,
      exercises: r.exercises,
      volumeKg: Math.round(r.volume),
      muscleGroups: (r.groups ?? '').split(',').filter(isMuscleGroup),
    }));
  },

  async getSession(id) {
    const db = await getDb();
    const row = await db.getFirstAsync<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM workout_sessions WHERE id = ?`, [
      id,
    ]);
    if (!row) return null;
    // rowid conserva el orden de inserción: los ejercicios salen en el orden en que se empezaron.
    const sets = await db.getAllAsync<SetRow>(`${SET_SELECT} WHERE w.session_id = ? ORDER BY w.rowid`, [id]);
    return { session: toSession(row), sets: sets.map(toSet) };
  },

  async getActiveSession() {
    const db = await getDb();
    const row = await db.getFirstAsync<SessionRow>(
      `SELECT ${SESSION_COLUMNS} FROM workout_sessions WHERE completed = 0 ORDER BY created_at DESC LIMIT 1`,
    );
    return row ? toSession(row) : null;
  },

  async createSession(date, copyFromId) {
    const db = await getDb();
    const id = createId('ws-');
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO workout_sessions (id, date, name, completed, created_at, started_at) VALUES (?, ?, '', 0, ?, ?)`,
        [id, date, now, now],
      );
      if (copyFromId) {
        await db.runAsync(
          `UPDATE workout_sessions SET (name, routine_id) =
             (SELECT name, routine_id FROM workout_sessions WHERE id = ?) WHERE id = ?`,
          [copyFromId, id],
        );
        const sets = await db.getAllAsync<{ exercise_id: string; set_index: number; reps: number; weight_kg: number }>(
          'SELECT exercise_id, set_index, reps, weight_kg FROM workout_sets WHERE session_id = ? ORDER BY rowid',
          [copyFromId],
        );
        for (const s of sets) {
          await db.runAsync(
            'INSERT INTO workout_sets (id, session_id, exercise_id, set_index, reps, weight_kg) VALUES (?, ?, ?, ?, ?, ?)',
            [createId('set-'), id, s.exercise_id, s.set_index, s.reps, s.weight_kg],
          );
        }
      }
    });
    return id;
  },

  async createFromRoutine(date, routine) {
    const db = await getDb();
    const id = createId('ws-');
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO workout_sessions (id, date, name, completed, created_at, started_at, routine_id)
       VALUES (?, ?, ?, 0, ?, ?, ?)`,
      [id, date, routine.name, now, now, routine.id],
    );
    return id;
  },

  async setsByMuscle(from, to) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ muscle_group: string; n: number }>(
      `SELECT e.muscle_group, COUNT(*) AS n FROM workout_sets w
       JOIN exercises e ON e.id = w.exercise_id
       JOIN workout_sessions s ON s.id = w.session_id
       WHERE s.completed = 1 AND s.date BETWEEN ? AND ? GROUP BY e.muscle_group`,
      [from, to],
    );
    return Object.fromEntries(rows.map((r) => [r.muscle_group, r.n]));
  },

  async exerciseSets(exerciseId) {
    const db = await getDb();
    const rows = await db.getAllAsync<SetRow & { date: string }>(
      `SELECT w.id, w.session_id, w.exercise_id, w.set_index, w.reps, w.weight_kg,
         e.name AS exercise_name, e.muscle_group, s.date
       FROM workout_sets w
       JOIN exercises e ON e.id = w.exercise_id
       JOIN workout_sessions s ON s.id = w.session_id
       WHERE s.completed = 1 AND w.exercise_id = ?
       ORDER BY s.date, s.created_at, w.set_index`,
      [exerciseId],
    );
    return rows.map((r) => ({ ...toSet(r), date: r.date }));
  },

  async renameSession(id, name) {
    const db = await getDb();
    await db.runAsync('UPDATE workout_sessions SET name = ? WHERE id = ?', [name, id]);
  },

  async finishSession(id, name) {
    const db = await getDb();
    await db.runAsync(
      'UPDATE workout_sessions SET completed = 1, name = ?, finished_at = COALESCE(finished_at, ?) WHERE id = ?',
      [name, new Date().toISOString(), id],
    );
  },

  async deleteSession(id) {
    const db = await getDb();
    const row = await db.getFirstAsync<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM workout_sessions WHERE id = ?`, [
      id,
    ]);
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM workout_sets WHERE session_id = ?', [id]);
      await db.runAsync('DELETE FROM workout_sessions WHERE id = ?', [id]);
    });
    return row ? toSession(row) : null;
  },

  async hasCompletedOn(date) {
    const db = await getDb();
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM workout_sessions WHERE date = ? AND completed = 1',
      [date],
    );
    return (row?.n ?? 0) > 0;
  },

  async addSet(sessionId, exerciseId, reps, weightKg) {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO workout_sets (id, session_id, exercise_id, set_index, reps, weight_kg)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(set_index), 0) + 1 FROM workout_sets
                         WHERE session_id = ? AND exercise_id = ?), ?, ?)`,
      [createId('set-'), sessionId, exerciseId, sessionId, exerciseId, reps, weightKg],
    );
  },

  async deleteSet(id) {
    const db = await getDb();
    await db.runAsync('DELETE FROM workout_sets WHERE id = ?', [id]);
  },

  async dailyTotals(from, to) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ date: string; workouts: number; volume: number }>(
      `SELECT s.date, COUNT(DISTINCT s.id) AS workouts, COALESCE(SUM(w.reps * w.weight_kg), 0) AS volume
       FROM workout_sessions s LEFT JOIN workout_sets w ON w.session_id = s.id
       WHERE s.completed = 1 AND s.date BETWEEN ? AND ?
       GROUP BY s.date`,
      [from, to],
    );
    return rows.map((r) => ({ date: r.date, workouts: r.workouts, volumeKg: Math.round(r.volume) }));
  },

  async historyFor(exerciseIds, sessionId) {
    if (exerciseIds.length === 0) return [];
    const db = await getDb();
    const marks = exerciseIds.map(() => '?').join(', ');
    const rows = await db.getAllAsync<SetRow & { date: string }>(
      `SELECT w.id, w.session_id, w.exercise_id, w.set_index, w.reps, w.weight_kg,
         e.name AS exercise_name, e.muscle_group, s.date
       FROM workout_sets w
       JOIN exercises e ON e.id = w.exercise_id
       JOIN workout_sessions s ON s.id = w.session_id
       WHERE s.completed = 1 AND s.id <> ? AND w.exercise_id IN (${marks})
         AND (s.date, s.created_at) < (SELECT date, created_at FROM workout_sessions WHERE id = ?)
       ORDER BY s.date DESC, s.created_at DESC, w.set_index`,
      [sessionId, ...exerciseIds, sessionId],
    );
    return rows.map((r) => ({ ...toSet(r), date: r.date }));
  },
};

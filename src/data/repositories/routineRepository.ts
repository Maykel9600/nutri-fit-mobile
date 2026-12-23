import { getDb } from '@/data/db/client';
import type { Routine } from '@/domain/workouts/routines';

export const routineRepository = {
  async list(): Promise<Routine[]> {
    const db = await getDb();
    const [routines, rows] = await Promise.all([
      db.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM routines ORDER BY position, rowid'),
      db.getAllAsync<{ routine_id: string; exercise_id: string; sets: number; reps_min: number; reps_max: number }>(
        'SELECT routine_id, exercise_id, sets, reps_min, reps_max FROM routine_exercises ORDER BY routine_id, position',
      ),
    ]);
    return routines.map((r) => ({
      ...r,
      exercises: rows
        .filter((e) => e.routine_id === r.id)
        .map((e) => ({ exerciseId: e.exercise_id, sets: e.sets, repsMin: e.reps_min, repsMax: e.reps_max })),
    }));
  },

  /** Crea o sustituye la rutina entera, sin moverla de sitio. */
  async save(routine: Routine): Promise<void> {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO routines (id, name, position) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM routines))
         ON CONFLICT(id) DO UPDATE SET name = excluded.name`,
        [routine.id, routine.name],
      );
      await db.runAsync('DELETE FROM routine_exercises WHERE routine_id = ?', [routine.id]);
      for (const [position, e] of routine.exercises.entries()) {
        await db.runAsync(
          `INSERT INTO routine_exercises (routine_id, position, exercise_id, sets, reps_min, reps_max)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [routine.id, position, e.exerciseId, e.sets, e.repsMin, e.repsMax],
        );
      }
    });
  },

  /** Los entrenos hechos con ella se conservan. */
  async remove(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM routines WHERE id = ?', [id]);
  },
};

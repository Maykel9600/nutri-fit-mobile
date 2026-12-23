import { getDb } from '@/data/db/client';
import { addDays } from '@/domain/diary/dates';
import type { Locale } from '@/i18n/i18n';

import { DEMO_DAYS, demoWeights, generateDemoData } from './demoGenerator';

export interface DemoLoadResult {
  meals: number;
  sessions: number;
  habitLogs: number;
}

/**
 * Inserta y elimina los datos de demostración. Nunca pisa datos del usuario:
 * se saltan los días que ya tienen comidas o entrenos, y los hábitos usan INSERT OR IGNORE.
 */
export const demoRepository = {
  async hasDemoData(): Promise<boolean> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ n: number }>(
      `SELECT (SELECT COUNT(*) FROM meal_entries WHERE id LIKE 'demo-%')
            + (SELECT COUNT(*) FROM workout_sessions WHERE id LIKE 'demo-%')
            + (SELECT COUNT(*) FROM habit_logs WHERE is_demo = 1)
            + (SELECT COUNT(*) FROM body_logs WHERE is_demo = 1) AS n`,
    );
    return (row?.n ?? 0) > 0;
  },

  async load(opts: { today: string; locale: Locale; targetKcal?: number; waterTargetMl?: number; weightKg?: number }): Promise<DemoLoadResult> {
    const db = await getDb();
    const from = addDays(opts.today, -DEMO_DAYS);
    const to = addDays(opts.today, -1);

    const [mealDates, workoutDates] = await Promise.all([
      db.getAllAsync<{ date: string }>(
        `SELECT DISTINCT date FROM meal_entries WHERE date BETWEEN ? AND ? AND id NOT LIKE 'demo-%'`,
        [from, to],
      ),
      db.getAllAsync<{ date: string }>(
        `SELECT DISTINCT date FROM workout_sessions WHERE date BETWEEN ? AND ? AND id NOT LIKE 'demo-%'`,
        [from, to],
      ),
    ]);

    const data = generateDemoData({
      ...opts,
      skipMealDates: new Set(mealDates.map((r) => r.date)),
      skipWorkoutDates: new Set(workoutDates.map((r) => r.date)),
    });

    const result: DemoLoadResult = { meals: 0, sessions: 0, habitLogs: 0 };
    const now = new Date().toISOString();

    await db.withTransactionAsync(async () => {
      for (const f of data.foods) {
        await db.runAsync(
          `INSERT OR IGNORE INTO foods (id, source, source_id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, fetched_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [f.id, f.source, f.sourceId, f.name, f.per100g.kcal, f.per100g.proteinG, f.per100g.carbsG, f.per100g.fatG, f.per100g.fiberG ?? null, now],
        );
      }
      for (const m of data.meals) {
        const r = await db.runAsync(
          `INSERT OR IGNORE INTO meal_entries
             (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, fiber_g, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [m.id, m.date, m.meal, m.foodId, m.foodName, m.grams, m.kcal, m.proteinG, m.carbsG, m.fatG, m.fiberG ?? null, m.createdAt],
        );
        result.meals += r.changes;
      }
      for (const s of data.sessions) {
        const r = await db.runAsync(
          `INSERT OR IGNORE INTO workout_sessions (id, date, name, completed, created_at, started_at, finished_at)
           VALUES (?, ?, ?, 1, ?, ?, ?)`,
          [s.id, s.date, s.name, s.startedAt, s.startedAt, s.finishedAt],
        );
        if (r.changes === 0) continue;
        result.sessions++;
        for (const set of s.sets) {
          await db.runAsync(
            `INSERT OR IGNORE INTO workout_sets (id, session_id, exercise_id, set_index, reps, weight_kg)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [set.id, s.id, set.exerciseId, set.setIndex, set.reps, set.weightKg],
          );
        }
      }
      for (const w of opts.weightKg ? demoWeights(opts.today, opts.weightKg) : []) {
        await db.runAsync('INSERT OR IGNORE INTO body_logs (date, weight_kg, is_demo) VALUES (?, ?, 1)', [w.date, w.weightKg]);
      }
      for (const l of data.habitLogs) {
        const r = await db.runAsync(
          'INSERT OR IGNORE INTO habit_logs (date, habit_id, value, is_demo) VALUES (?, ?, ?, 1)',
          [l.date, l.habitId, l.value],
        );
        result.habitLogs += r.changes;
      }
    });
    return result;
  },

  /** Borra solo lo generado; un alimento demo usado en una comida o receta propia se conserva. */
  async clear(): Promise<void> {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(`DELETE FROM workout_sets WHERE session_id LIKE 'demo-%'`);
      await db.runAsync(`DELETE FROM workout_sessions WHERE id LIKE 'demo-%'`);
      await db.runAsync(`DELETE FROM meal_entries WHERE id LIKE 'demo-%'`);
      await db.runAsync('DELETE FROM habit_logs WHERE is_demo = 1');
      await db.runAsync('DELETE FROM body_logs WHERE is_demo = 1');
      await db.runAsync(
        `DELETE FROM foods WHERE id LIKE 'custom:demo-%'
           AND NOT EXISTS (SELECT 1 FROM meal_entries m WHERE m.food_id = foods.id)
           AND NOT EXISTS (SELECT 1 FROM recipe_ingredients r WHERE r.food_id = foods.id)`,
      );
    });
  },
};

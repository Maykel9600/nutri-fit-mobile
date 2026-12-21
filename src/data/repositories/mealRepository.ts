import { getDb } from '@/data/db/client';
import type { MealEntry, MealType } from '@/domain/diary/types';

interface MealRow {
  id: string;
  date: string;
  meal: MealType;
  food_id: string;
  food_name: string;
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

const COLUMNS = 'id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at';

const toEntry = (r: MealRow): MealEntry => ({
  id: r.id,
  date: r.date,
  meal: r.meal,
  foodId: r.food_id,
  foodName: r.food_name,
  grams: r.grams,
  kcal: r.kcal,
  proteinG: r.protein_g,
  carbsG: r.carbs_g,
  fatG: r.fat_g,
  createdAt: r.created_at,
});

export interface MealRepository {
  listByDate(date: string): Promise<MealEntry[]>;
  getById(id: string): Promise<MealEntry | null>;
  /** Inserta o reemplaza (editar cantidad o comida conserva id y hora de creación). */
  save(entry: MealEntry): Promise<void>;
  remove(id: string): Promise<void>;
  /** Totales por día entre dos fechas (incluidas); solo días con comidas. */
  dailyTotals(from: string, to: string): Promise<{ date: string; kcal: number; proteinG: number }[]>;
}

export const mealRepository: MealRepository = {
  async listByDate(date) {
    const db = await getDb();
    const rows = await db.getAllAsync<MealRow>(
      `SELECT ${COLUMNS} FROM meal_entries WHERE date = ? ORDER BY created_at`,
      [date],
    );
    return rows.map(toEntry);
  },

  async getById(id) {
    const db = await getDb();
    const row = await db.getFirstAsync<MealRow>(`SELECT ${COLUMNS} FROM meal_entries WHERE id = ?`, [id]);
    return row ? toEntry(row) : null;
  },

  async save(e) {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO meal_entries (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date = excluded.date, meal = excluded.meal, grams = excluded.grams, kcal = excluded.kcal,
         protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, fat_g = excluded.fat_g`,
      [e.id, e.date, e.meal, e.foodId, e.foodName, e.grams, e.kcal, e.proteinG, e.carbsG, e.fatG, e.createdAt],
    );
  },

  async remove(id) {
    const db = await getDb();
    await db.runAsync('DELETE FROM meal_entries WHERE id = ?', [id]);
  },

  async dailyTotals(from, to) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ date: string; kcal: number; protein_g: number }>(
      `SELECT date, SUM(kcal) AS kcal, SUM(protein_g) AS protein_g FROM meal_entries
       WHERE date BETWEEN ? AND ? GROUP BY date`,
      [from, to],
    );
    return rows.map((r) => ({ date: r.date, kcal: Math.round(r.kcal), proteinG: Math.round(r.protein_g) }));
  },
};

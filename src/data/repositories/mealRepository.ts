import { getDb } from '@/data/db/client';
import { isQuickEntry, type MealEntry, type MealType } from '@/domain/diary/types';
import type { AmountUnit, BaseUnit } from '@/domain/foods/types';
import { parseSnapshot, snapshotTotals } from '@/domain/recipes/recipes';

export interface MealRow {
  id: string;
  date: string;
  meal: MealType;
  food_id: string | null;
  food_name: string;
  grams: number;
  base_unit: BaseUnit;
  amount: number | null;
  unit: AmountUnit | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number | null;
  recipe_id: string | null;
  snapshot: string | null;
  created_at: string;
}

const COLUMNS =
  'id, date, meal, food_id, food_name, grams, base_unit, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, recipe_id, snapshot, created_at';

/** Un registro sin alimento ni receta (añadido rápido) lo dice expresamente: la tabla exige un origen. */
const QUICK = '{"quick":true}';

export const toEntry = (r: MealRow): MealEntry => {
  const snapshot = parseSnapshot(r.snapshot);
  return {
  id: r.id,
  date: r.date,
  meal: r.meal,
  foodId: r.food_id,
  foodName: r.food_name,
  grams: r.grams,
  baseUnit: r.base_unit,
  amount: r.amount ?? undefined,
  unit: r.unit ?? undefined,
  kcal: r.kcal,
  proteinG: r.protein_g,
  carbsG: r.carbs_g,
  fatG: r.fat_g,
  // La copia de una receta anterior a la 1.4.0 ya guardaba la fibra de sus ingredientes.
  fiberG: r.fiber_g ?? (snapshot ? snapshotTotals(snapshot).fiberG : undefined),
  recipeId: r.recipe_id ?? undefined,
  snapshot,
  createdAt: r.created_at,
  };
};

export interface MealRepository {
  listByDate(date: string): Promise<MealEntry[]>;
  getById(id: string): Promise<MealEntry | null>;
  /** Inserta o reemplaza (editar cantidad o comida conserva id y hora de creación). */
  save(entry: MealEntry): Promise<void>;
  /** Inserta varias entradas a la vez: o todas o ninguna. */
  saveMany(entries: readonly MealEntry[]): Promise<void>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<void>;
  /** Último día anterior a `date` con registros, para cada comida. */
  lastDatesBefore(date: string): Promise<Partial<Record<MealType, string>>>;
  /** Totales por día entre dos fechas (incluidas); solo días con comidas. */
  dailyTotals(from: string, to: string): Promise<{ date: string; kcal: number; proteinG: number }[]>;
}

async function insertEntry(db: Awaited<ReturnType<typeof getDb>>, e: MealEntry): Promise<void> {
  await db.runAsync(
    `INSERT INTO meal_entries (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       date = excluded.date, meal = excluded.meal, food_name = excluded.food_name, grams = excluded.grams, amount = excluded.amount,
       unit = excluded.unit, kcal = excluded.kcal, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
       fat_g = excluded.fat_g, fiber_g = excluded.fiber_g, snapshot = excluded.snapshot`,
    [
      e.id,
      e.date,
      e.meal,
      e.foodId,
      e.foodName,
      e.grams,
      e.baseUnit ?? 'g',
      e.amount ?? null,
      e.unit ?? null,
      e.kcal,
      e.proteinG,
      e.carbsG,
      e.fatG,
      e.fiberG ?? null,
      e.recipeId ?? null,
      e.snapshot ? JSON.stringify(e.snapshot) : isQuickEntry(e) ? QUICK : null,
      e.createdAt,
    ],
  );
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
    await insertEntry(await getDb(), e);
  },

  async saveMany(entries) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const e of entries) await insertEntry(db, e);
    });
  },

  async removeMany(ids) {
    if (ids.length === 0) return;
    const db = await getDb();
    await db.runAsync(`DELETE FROM meal_entries WHERE id IN (${ids.map(() => '?').join(', ')})`, [...ids]);
  },

  async lastDatesBefore(date) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ meal: MealType; date: string }>(
      'SELECT meal, MAX(date) AS date FROM meal_entries WHERE date < ? GROUP BY meal',
      [date],
    );
    return Object.fromEntries(rows.map((r) => [r.meal, r.date]));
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

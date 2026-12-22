import { getDb } from '@/data/db/client';
import type { BaseUnit, DietInfo, FoodSource, ServingUnit, StoredFood } from '@/domain/foods/types';

import type { FoodStore } from './foodRepository.core';

export interface FoodRow {
  id: string;
  source: FoodSource;
  source_id: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  image_url: string | null;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  serving_g: number | null;
  base_unit: BaseUnit;
  serving_unit: ServingUnit;
  is_favorite: number;
  gluten_free: number | null;
  lactose_free: number | null;
  vegetarian: number | null;
}

export const FOOD_COLUMNS =
  'id, source, source_id, barcode, name, brand, image_url, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, serving_g, base_unit, serving_unit, is_favorite, gluten_free, lactose_free, vegetarian';

const toFlag = (n: number | null) => (n === null ? undefined : n === 1);
const fromFlag = (b: boolean | undefined) => (b === undefined ? null : b ? 1 : 0);

function toDiet(r: FoodRow): DietInfo | undefined {
  const diet = { glutenFree: toFlag(r.gluten_free), lactoseFree: toFlag(r.lactose_free), vegetarian: toFlag(r.vegetarian) };
  return Object.values(diet).some((v) => v !== undefined) ? diet : undefined;
}

/** La búsqueda de texto trae menos etiquetas que el código de barras: lo que ya consta no se pierde. */
const mergeFlag = (c: string) =>
  `${c} = CASE WHEN excluded.source = 'custom' THEN excluded.${c} ELSE COALESCE(excluded.${c}, foods.${c}) END`;

export function toFood(r: FoodRow): StoredFood {
  return {
    id: r.id,
    source: r.source,
    sourceId: r.source_id,
    barcode: r.barcode ?? undefined,
    name: r.name,
    brand: r.brand ?? undefined,
    imageUrl: r.image_url ?? undefined,
    per100g: {
      kcal: r.kcal_100g,
      proteinG: r.protein_100g,
      carbsG: r.carbs_100g,
      fatG: r.fat_100g,
      ...(r.fiber_100g !== null ? { fiberG: r.fiber_100g } : {}),
    },
    servingG: r.serving_g ?? undefined,
    baseUnit: r.base_unit,
    servingUnit: r.serving_unit,
    isFavorite: r.is_favorite === 1,
    diet: toDiet(r),
  };
}

/** Escapa los comodines de LIKE en texto del usuario. */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const sqliteFoodStore: FoodStore = {
  async upsertFoods(foods, fetchedAt) {
    if (foods.length === 0) return;
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const f of foods) {
        // Se actualizan los datos de la API pero se conservan favorito y último uso.
        await db.runAsync(
          `INSERT INTO foods (id, source, source_id, barcode, name, brand, image_url, kcal_100g, protein_100g,
                              carbs_100g, fat_100g, fiber_100g, serving_g, base_unit, serving_unit, fetched_at,
                              gluten_free, lactose_free, vegetarian)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             barcode = excluded.barcode, name = excluded.name, brand = excluded.brand,
             image_url = excluded.image_url, kcal_100g = excluded.kcal_100g,
             protein_100g = excluded.protein_100g, carbs_100g = excluded.carbs_100g,
             fat_100g = excluded.fat_100g, fiber_100g = excluded.fiber_100g,
             serving_g = excluded.serving_g, base_unit = excluded.base_unit,
             serving_unit = excluded.serving_unit, fetched_at = excluded.fetched_at,
             ${mergeFlag('gluten_free')}, ${mergeFlag('lactose_free')}, ${mergeFlag('vegetarian')}`,
          [
            f.id,
            f.source,
            f.sourceId,
            f.barcode ?? null,
            f.name,
            f.brand ?? null,
            f.imageUrl ?? null,
            f.per100g.kcal,
            f.per100g.proteinG,
            f.per100g.carbsG,
            f.per100g.fatG,
            f.per100g.fiberG ?? null,
            f.servingG ?? null,
            f.baseUnit ?? 'g',
            f.servingUnit ?? 'serving',
            fetchedAt,
            fromFlag(f.diet?.glutenFree),
            fromFlag(f.diet?.lactoseFree),
            fromFlag(f.diet?.vegetarian),
          ],
        );
      }
    });
  },

  async getFoodsByIds(ids) {
    if (ids.length === 0) return [];
    const db = await getDb();
    const rows = await db.getAllAsync<FoodRow>(
      `SELECT ${FOOD_COLUMNS} FROM foods WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    );
    const byId = new Map(rows.map((r) => [r.id, toFood(r)]));
    return ids.map((id) => byId.get(id)).filter((f): f is StoredFood => !!f); // respeta el orden de la API
  },

  async getSearch(key) {
    const db = await getDb();
    const row = await db.getFirstAsync<{ food_ids: string; has_more: number; fetched_at: string }>(
      'SELECT food_ids, has_more, fetched_at FROM search_cache WHERE cache_key = ?',
      [key],
    );
    if (!row) return null;
    return { foodIds: JSON.parse(row.food_ids) as string[], hasMore: row.has_more === 1, fetchedAt: row.fetched_at };
  },

  async saveSearch({ key, source, query, page, foodIds, hasMore, fetchedAt }) {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO search_cache (cache_key, source, query, page, food_ids, has_more, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [key, source, query, page, JSON.stringify(foodIds), hasMore ? 1 : 0, fetchedAt],
    );
  },

  async searchLocal(query, limit) {
    const db = await getDb();
    const pattern = likePattern(query);
    const rows = await db.getAllAsync<FoodRow>(
      `SELECT ${FOOD_COLUMNS} FROM foods
       WHERE archived = 0 AND (name LIKE ? ESCAPE '\\' OR brand LIKE ? ESCAPE '\\')
       ORDER BY is_favorite DESC, last_used_at DESC, name
       LIMIT ?`,
      [pattern, pattern, limit],
    );
    return rows.map(toFood);
  },

  async getByBarcode(barcode) {
    const db = await getDb();
    const row = await db.getFirstAsync<FoodRow>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE barcode = ? LIMIT 1`, [
      barcode,
    ]);
    return row ? toFood(row) : null;
  },

  async setFavorite(id, favorite) {
    const db = await getDb();
    await db.runAsync('UPDATE foods SET is_favorite = ? WHERE id = ?', [favorite ? 1 : 0, id]);
  },

  async listFavorites() {
    const db = await getDb();
    const rows = await db.getAllAsync<FoodRow>(
      `SELECT ${FOOD_COLUMNS} FROM foods WHERE is_favorite = 1 AND archived = 0 ORDER BY name LIMIT 50`,
    );
    return rows.map(toFood);
  },

  async markUsed(id, at) {
    const db = await getDb();
    await db.runAsync('UPDATE foods SET last_used_at = ? WHERE id = ?', [at, id]);
  },

  async listRecentFoods(limit) {
    const db = await getDb();
    const rows = await db.getAllAsync<FoodRow>(
      `SELECT ${FOOD_COLUMNS} FROM foods WHERE last_used_at IS NOT NULL AND archived = 0 ORDER BY last_used_at DESC LIMIT ?`,
      [limit],
    );
    return rows.map(toFood);
  },

  async listOwn() {
    const db = await getDb();
    const rows = await db.getAllAsync<FoodRow>(
      `SELECT ${FOOD_COLUMNS} FROM foods
       WHERE archived = 0 AND (source = 'custom' OR is_favorite = 1)
       ORDER BY source = 'custom' DESC, is_favorite DESC, last_used_at DESC, name COLLATE NOCASE`,
    );
    return rows.map(toFood);
  },

  async archive(id) {
    const db = await getDb();
    await db.runAsync(`UPDATE foods SET archived = 1, is_favorite = 0 WHERE id = ? AND source = 'custom'`, [id]);
  },

  async listRecentQueries(source, limit) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ query: string }>(
      `SELECT query FROM search_cache
       WHERE source = ? AND page = 1 AND query IS NOT NULL
       GROUP BY query ORDER BY MAX(fetched_at) DESC LIMIT ?`,
      [source, limit],
    );
    return rows.map((r) => r.query);
  },
};

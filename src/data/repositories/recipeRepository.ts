import { getDb } from '@/data/db/client';
import type { AmountUnit } from '@/domain/foods/types';
import type { Recipe, RecipeIngredient } from '@/domain/recipes/recipes';

import { FOOD_COLUMNS, type FoodRow, toFood } from './sqliteFoodStore';

interface RecipeRow {
  id: string;
  name: string;
  servings: number;
  updated_at: string;
}

type IngredientRow = FoodRow & {
  ingredient_id: string;
  recipe_id: string;
  grams: number;
  amount: number;
  unit: AmountUnit;
};

const FOOD_SELECT = FOOD_COLUMNS.split(', ')
  .map((c) => `f.${c}`)
  .join(', ');

const toIngredient = (r: IngredientRow): RecipeIngredient => ({
  id: r.ingredient_id,
  food: toFood(r),
  grams: r.grams,
  amount: r.amount,
  unit: r.unit,
});

async function load(where: string, params: string[]): Promise<Recipe[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RecipeRow>(
    `SELECT id, name, servings, updated_at FROM recipes ${where}
     ORDER BY COALESCE(last_used_at, updated_at) DESC`,
    params,
  );
  if (rows.length === 0) return [];
  const marks = rows.map(() => '?').join(', ');
  const ingredients = await db.getAllAsync<IngredientRow>(
    `SELECT i.id AS ingredient_id, i.recipe_id, i.grams, i.amount, i.unit, ${FOOD_SELECT}
     FROM recipe_ingredients i JOIN foods f ON f.id = i.food_id
     WHERE i.recipe_id IN (${marks}) ORDER BY i.position`,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    servings: r.servings,
    updatedAt: r.updated_at,
    ingredients: ingredients.filter((i) => i.recipe_id === r.id).map(toIngredient),
  }));
}

export interface RecipeRepository {
  /** Las usadas más recientemente primero, con sus ingredientes. */
  list(): Promise<Recipe[]>;
  getById(id: string): Promise<Recipe | null>;
  /** Crea o reemplaza la receta y todos sus ingredientes en una transacción. */
  save(recipe: Recipe): Promise<void>;
  /** Borra la receta; lo ya registrado en el diario conserva su copia. */
  remove(id: string): Promise<void>;
  markUsed(id: string): Promise<void>;
  /** Recetas que el plan de comidas incluye siempre. */
  listPinned(): Promise<string[]>;
  setPinned(id: string, pinned: boolean): Promise<void>;
}

export const recipeRepository: RecipeRepository = {
  list: () => load('', []),
  getById: async (id) => (await load('WHERE id = ?', [id]))[0] ?? null,

  async save(recipe) {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO recipes (id, name, servings, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, servings = excluded.servings, updated_at = excluded.updated_at`,
        [recipe.id, recipe.name, recipe.servings, recipe.updatedAt, recipe.updatedAt],
      );
      await db.runAsync('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [recipe.id]);
      for (const [position, i] of recipe.ingredients.entries()) {
        await db.runAsync(
          `INSERT INTO recipe_ingredients (id, recipe_id, food_id, position, grams, amount, unit)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [i.id, recipe.id, i.food.id, position, i.grams, i.amount, i.unit],
        );
      }
    });
  },

  async remove(id) {
    const db = await getDb();
    await db.runAsync('DELETE FROM recipes WHERE id = ?', [id]);
  },

  async markUsed(id) {
    const db = await getDb();
    await db.runAsync('UPDATE recipes SET last_used_at = ? WHERE id = ?', [new Date().toISOString(), id]);
  },

  async listPinned() {
    const db = await getDb();
    return (await db.getAllAsync<{ id: string }>('SELECT id FROM recipes WHERE pinned = 1')).map((r) => r.id);
  },

  async setPinned(id, pinned) {
    const db = await getDb();
    await db.runAsync('UPDATE recipes SET pinned = ? WHERE id = ?', [pinned ? 1 : 0, id]);
  },
};

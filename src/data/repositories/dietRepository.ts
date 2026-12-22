import { getDb } from '@/data/db/client';
import { isBasicId } from '@/domain/diet/basicFoods';
import type { CatalogInput } from '@/domain/diet/engine';
import {
  DEFAULT_PREFS,
  type DietPlan,
  type DietPrefs,
  type FoodRole,
  type ItemRole,
  type MealsPerDay,
  type PlanItem,
  type SlotKey,
} from '@/domain/diet/types';
import type { MealType } from '@/domain/diary/types';
import type { StoredFood } from '@/domain/foods/types';
import type { Goal } from '@/domain/nutrition/types';

import { recipeRepository } from './recipeRepository';
import { FOOD_COLUMNS, type FoodRow, sqliteFoodStore, toFood } from './sqliteFoodStore';

interface PrefsRow {
  goal: Goal | null;
  meals_per_day: MealsPerDay;
  gluten_free: number;
  lactose_free: number;
  vegetarian: number;
  variant: number;
}

/** Alimentos que solo están en caché: los últimos vistos bastan para ofrecer alternativas. */
const CACHED_LIMIT = 200;

export interface DietRepository {
  getPrefs(): Promise<DietPrefs>;
  savePrefs(prefs: DietPrefs): Promise<void>;
  /** Plan guardado, o `null` si aún no hay ninguno. */
  getPlan(): Promise<DietPlan | null>;
  /** Sustituye el plan entero en una transacción. */
  savePlan(plan: DietPlan): Promise<void>;
  /** Todo lo que el motor puede combinar: alimentos del dispositivo, recetas y su uso. */
  loadCatalog(): Promise<CatalogInput>;
  /** Los básicos viven en el código: se guardan al usarlos, para que diario y plan puedan apuntarles. */
  ensureStored(foods: readonly StoredFood[]): Promise<void>;
}

export const dietRepository: DietRepository = {
  async getPrefs() {
    const db = await getDb();
    const r = await db.getFirstAsync<PrefsRow>(
      'SELECT goal, meals_per_day, gluten_free, lactose_free, vegetarian, variant FROM diet_prefs WHERE id = 1',
    );
    if (!r) return DEFAULT_PREFS;
    return {
      goal: r.goal,
      mealsPerDay: r.meals_per_day,
      exclusions: [
        ...(r.gluten_free ? (['glutenFree'] as const) : []),
        ...(r.lactose_free ? (['lactoseFree'] as const) : []),
        ...(r.vegetarian ? (['vegetarian'] as const) : []),
      ],
      variant: r.variant,
    };
  },

  async savePrefs(p) {
    const db = await getDb();
    const has = (e: DietPrefs['exclusions'][number]) => (p.exclusions.includes(e) ? 1 : 0);
    await db.runAsync(
      `INSERT OR REPLACE INTO diet_prefs (id, goal, meals_per_day, gluten_free, lactose_free, vegetarian, variant)
       VALUES (1, ?, ?, ?, ?, ?, ?)`,
      [p.goal, p.mealsPerDay, has('glutenFree'), has('lactoseFree'), has('vegetarian'), p.variant],
    );
  },

  async getPlan() {
    const db = await getDb();
    const meals = await db.getAllAsync<{ slot: SlotKey; pinned: number }>(
      'SELECT slot, pinned FROM diet_plan_meals ORDER BY position',
    );
    if (meals.length === 0) return null;
    const rows = await db.getAllAsync<{
      slot: SlotKey;
      role: ItemRole;
      food_id: string | null;
      recipe_id: string | null;
      quantity: number;
    }>('SELECT slot, role, food_id, recipe_id, quantity FROM diet_plan_items ORDER BY slot, position');

    const foodIds = [...new Set(rows.flatMap((r) => r.food_id ?? []))];
    const foods = new Map((await sqliteFoodStore.getFoodsByIds(foodIds)).map((f) => [f.id, f]));
    const recipes = new Map(
      rows.some((r) => r.recipe_id) ? (await recipeRepository.list()).map((r) => [r.id, r]) : [],
    );
    const items = (slot: SlotKey) =>
      rows
        .filter((r) => r.slot === slot)
        .flatMap((r): PlanItem[] => {
          const food = foods.get(r.food_id ?? '');
          if (food) return [{ kind: 'food', role: r.role as FoodRole, food, grams: r.quantity }];
          const recipe = recipes.get(r.recipe_id ?? '');
          return recipe ? [{ kind: 'recipe', role: 'recipe', recipe, portions: r.quantity }] : [];
        });
    return { meals: meals.map((m) => ({ slot: m.slot, pinned: m.pinned === 1, items: items(m.slot) })) };
  },

  async savePlan(plan) {
    await this.ensureStored(plan.meals.flatMap((m) => m.items.flatMap((i) => (i.kind === 'food' ? [i.food] : []))));
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM diet_plan_items');
      await db.runAsync('DELETE FROM diet_plan_meals');
      for (const [position, m] of plan.meals.entries()) {
        await db.runAsync('INSERT INTO diet_plan_meals (slot, position, pinned) VALUES (?, ?, ?)', [
          m.slot,
          position,
          m.pinned ? 1 : 0,
        ]);
        for (const [index, i] of m.items.entries()) {
          await db.runAsync(
            `INSERT INTO diet_plan_items (slot, position, role, food_id, recipe_id, quantity) VALUES (?, ?, ?, ?, ?, ?)`,
            i.kind === 'food'
              ? [m.slot, index, i.role, i.food.id, null, i.grams]
              : [m.slot, index, i.role, null, i.recipe.id, i.portions],
          );
        }
      }
    });
  },

  async loadCatalog() {
    const db = await getDb();
    const rows = await db.getAllAsync<FoodRow & { used: number }>(
      `SELECT ${FOOD_COLUMNS}, last_used_at IS NOT NULL AS used FROM foods
       WHERE archived = 0 AND (source = 'custom' OR is_favorite = 1 OR last_used_at IS NOT NULL
         OR id IN (SELECT id FROM foods WHERE source <> 'custom' ORDER BY fetched_at DESC, id LIMIT ?))`,
      [CACHED_LIMIT],
    );
    const usage = await db.getAllAsync<{ id: string; meal: MealType }>(
      `SELECT DISTINCT COALESCE(recipe_id, food_id) AS id, meal FROM meal_entries
       WHERE COALESCE(recipe_id, food_id) IS NOT NULL ORDER BY id, meal`,
    );
    const byId: Record<string, MealType[]> = {};
    for (const u of usage) (byId[u.id] ??= []).push(u.meal);
    const pinned = new Set(await recipeRepository.listPinned());
    return {
      foods: rows.map((r) => ({ food: toFood(r), used: r.used === 1 })),
      recipes: (await recipeRepository.list()).map((recipe) => ({ recipe, pinned: pinned.has(recipe.id) })),
      usage: byId,
    };
  },

  async ensureStored(foods) {
    const basics = new Map(foods.filter((f) => isBasicId(f.id)).map((f) => [f.id, f]));
    await sqliteFoodStore.upsertFoods([...basics.values()], new Date().toISOString());
  },
};

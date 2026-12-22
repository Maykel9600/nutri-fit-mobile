import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { backupRepository, parseBackup } from '@/data/backup/backupRepository';
import { migrate } from '@/data/db/migrations';
import { buildCatalog, buildDietPlan, dietTargets } from '@/domain/diet/engine';
import { planEntries, planTotals } from '@/domain/diet/plan';
import { DEFAULT_PREFS, type DietPlan, type DietPrefs, SLOT_MEAL } from '@/domain/diet/types';
import { sumNutrients } from '@/domain/diary/diary';
import type { Food } from '@/domain/foods/types';
import type { UserProfile } from '@/domain/nutrition/types';
import type { Recipe } from '@/domain/recipes/recipes';
import { openTestDb, type TestDb } from '@/test/sqliteTestDb';

import { dietRepository } from './dietRepository';
import { mealRepository } from './mealRepository';
import { recipeRepository } from './recipeRepository';
import { sqliteFoodStore } from './sqliteFoodStore';

let mockDb: TestDb;
jest.mock('@/data/db/client', () => ({ getDb: async () => mockDb }));

const profile: UserProfile = { sex: 'male', age: 30, heightCm: 178, weightKg: 80, activityLevel: 'moderate', goal: 'bulk' };
const off = (n: number, extra: Partial<Food> = {}): Food => ({
  id: `off:${n}`,
  source: 'off',
  sourceId: String(n),
  name: `Producto ${n}`,
  per100g: { kcal: 110, proteinG: 23, carbsG: 0, fatG: 2 },
  ...extra,
});
const milk = off(1, { name: 'Leche', baseUnit: 'ml', per100g: { kcal: 46, proteinG: 3.2, carbsG: 4.8, fatG: 1.6 } });
const shake: Recipe = {
  id: 'r1',
  name: 'Batido',
  servings: 1,
  updatedAt: '2026-12-22',
  ingredients: [{ id: 'i1', food: milk, grams: 500, amount: 500, unit: 'ml' }],
};

async function propose(prefs: DietPrefs = DEFAULT_PREFS): Promise<DietPlan> {
  const catalog = buildCatalog(await dietRepository.loadCatalog());
  return buildDietPlan({ targets: dietTargets(profile, prefs), goal: 'bulk', prefs, catalog }).plan;
}

beforeEach(async () => {
  mockDb = openTestDb();
  await migrate(mockDb);
  await sqliteFoodStore.upsertFoods([milk], '2026-12-22T09:00:00Z');
  await recipeRepository.save(shake);
  await recipeRepository.setPinned('r1', true);
});

describe('preferencias', () => {
  it('se guardan y, sin nada guardado, hay valores por defecto', async () => {
    expect(await dietRepository.getPrefs()).toEqual(DEFAULT_PREFS);
    const prefs: DietPrefs = { goal: 'cut', mealsPerDay: 5, exclusions: ['glutenFree', 'vegetarian'], variant: 3 };
    await dietRepository.savePrefs(prefs);
    await dietRepository.savePrefs(prefs);
    expect(await dietRepository.getPrefs()).toEqual(prefs);
  });
});

describe('plan guardado', () => {
  it('se recupera con los mismos elementos, cantidades y totales', async () => {
    expect(await dietRepository.getPlan()).toBeNull();
    const plan = await propose();
    plan.meals[1].pinned = true;
    await dietRepository.savePlan(plan);
    const saved = (await dietRepository.getPlan())!;
    expect(saved.meals.map((m) => [m.slot, m.pinned, m.items.length])).toEqual(
      plan.meals.map((m) => [m.slot, m.pinned, m.items.length]),
    );
    expect(planTotals(saved)).toEqual(planTotals(plan));
    await dietRepository.savePlan({ meals: plan.meals.slice(0, 2) });
    expect((await dietRepository.getPlan())!.meals).toHaveLength(2);
  });

  it('borrar una receta la quita del plan; editarla conserva que esté fija', async () => {
    await dietRepository.savePlan(await propose());
    const count = async () => (await dietRepository.getPlan())!.meals.flatMap((m) => m.items).filter((i) => i.kind === 'recipe').length;
    expect(await count()).toBe(1);
    await recipeRepository.save({ ...shake, name: 'Otro nombre' });
    expect(await recipeRepository.listPinned()).toEqual(['r1']);
    await recipeRepository.remove('r1');
    expect(await count()).toBe(0);
  });

  it('si algo falla, se conserva el plan anterior', async () => {
    const plan = await propose();
    await dietRepository.savePlan(plan);
    const bad: DietPlan = { meals: [{ slot: 'lunch', pinned: false, items: [{ kind: 'food', role: 'protein', food: { ...off(99), isFavorite: false }, grams: 100 }] }] };
    await expect(dietRepository.savePlan(bad)).rejects.toThrow();
    expect((await dietRepository.getPlan())!.meals).toHaveLength(4);
  });
});

describe('catálogo', () => {
  it('cruza propios, favoritos, usados y cacheados, y sabe en qué comida se usan', async () => {
    await sqliteFoodStore.upsertFoods([off(2), off(3), { ...off(4), id: 'custom:u-4', source: 'custom', sourceId: 'u-4' }], '2026-12-22T09:00:00Z');
    await sqliteFoodStore.setFavorite('off:2', true);
    await sqliteFoodStore.archive('custom:u-4');
    await mockDb.runAsync(
      `INSERT INTO meal_entries (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at)
       VALUES ('m1', '2026-12-20', 'dinner', 'off:2', 'x', 100, 1, 1, 1, 1, 'x')`,
    );
    const input = await dietRepository.loadCatalog();
    expect(input.usage).toEqual({ 'off:2': ['dinner'] });
    expect(input.recipes).toMatchObject([{ pinned: true, recipe: { id: 'r1' } }]);
    const byId = Object.fromEntries(buildCatalog(input).foods.map((c) => [c.food.id, c]));
    expect(byId['off:2']).toMatchObject({ origin: 'favorite', role: 'protein', meals: ['dinner'] });
    expect(byId['off:3']).toMatchObject({ origin: 'cached' });
    expect(byId['custom:u-4']).toBeUndefined();
  });

  it('las etiquetas del código de barras no se pierden en una búsqueda; en un propio sí se pueden quitar', async () => {
    const own: Food = { ...off(5), id: 'custom:u-5', source: 'custom', sourceId: 'u-5', diet: { glutenFree: true } };
    await sqliteFoodStore.upsertFoods([off(6, { diet: { glutenFree: true, vegetarian: false } }), own], 'a');
    await sqliteFoodStore.upsertFoods([off(6, { diet: { vegetarian: true } }), { ...own, diet: {} }], 'b');
    const [api, custom] = await sqliteFoodStore.getFoodsByIds(['off:6', 'custom:u-5']);
    expect(api.diet).toEqual({ glutenFree: true, lactoseFree: undefined, vegetarian: true });
    expect(custom.diet).toBeUndefined();
  });
});

it('registrar el plan entero deja en el diario los mismos totales', async () => {
  const plan = await propose();
  let n = 0;
  const entries = planEntries(
    plan.meals.map((m) => ({ meal: SLOT_MEAL[m.slot], items: m.items })),
    { date: '2026-12-22', now: new Date('2026-12-22T10:00:00Z'), newId: () => `m${++n}` },
  );
  await dietRepository.ensureStored(plan.meals.flatMap((m) => m.items.flatMap((i) => (i.kind === 'food' ? [i.food] : []))));
  await mealRepository.saveMany(entries);
  const day = await mealRepository.listByDate('2026-12-22');
  expect(day.map((e) => e.id)).toEqual(entries.map((e) => e.id));
  expect(sumNutrients(day)).toEqual(planTotals(plan));
});

describe('copia de seguridad', () => {
  it('incluye plan, preferencias y recetas fijas, también con alimentos que solo están en el plan', async () => {
    await sqliteFoodStore.upsertFoods([off(7)], 'a');
    const plan = await propose();
    plan.meals[0].items.push({ kind: 'food', role: 'protein', food: { ...off(7), isFavorite: false }, grams: 100 });
    await dietRepository.savePlan(plan);
    await dietRepository.savePrefs({ ...DEFAULT_PREFS, mealsPerDay: 5 });
    const json = JSON.stringify(await backupRepository.exportAll());

    mockDb = openTestDb();
    await migrate(mockDb);
    await backupRepository.restore(parseBackup(json));
    expect(planTotals((await dietRepository.getPlan())!)).toEqual(planTotals(plan));
    expect((await dietRepository.getPrefs()).mealsPerDay).toBe(5);
    expect(await recipeRepository.listPinned()).toEqual(['r1']);
  });

  it('una copia de la 1.1.0 o la 1.2.0 (esquema 5) se importa sin plan y sin errores', async () => {
    const backup = await backupRepository.exportAll();
    const old = JSON.parse(JSON.stringify({ ...backup, schemaVersion: 5 }));
    for (const t of ['diet_prefs', 'diet_plan_meals', 'diet_plan_items']) delete old.tables[t];
    for (const f of old.tables.foods) for (const c of ['gluten_free', 'lactose_free', 'vegetarian']) delete f[c];
    for (const r of old.tables.recipes) delete r.pinned;
    await dietRepository.savePlan(await propose());

    await backupRepository.restore(parseBackup(JSON.stringify(old)));
    expect(await dietRepository.getPlan()).toBeNull();
    expect(await recipeRepository.list()).toHaveLength(1);
    expect((await propose()).meals).toHaveLength(4);
  });

  it('sigue rechazando una copia a la que le falta una tabla antigua', async () => {
    const { foods: _foods, ...tables } = (await backupRepository.exportAll()).tables;
    expect(() => parseBackup(JSON.stringify({ app: 'nutrifit', schemaVersion: 6, appVersion: '1.3.0', exportedAt: '', tables }))).toThrow();
  });
});

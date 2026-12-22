import { describe, expect, it } from '@jest/globals';

import type { Recipe } from '@/domain/recipes/recipes';
import { getI18n } from '@/i18n/i18n';

import { BASIC_FOODS, BASIC_PREFIX } from './basicFoods';
import { buildCatalog } from './engine';
import { explainItem, findSwaps, itemAmount, itemId, itemNutrients, planEntries, withAmount } from './plan';
import type { FoodRole, PlanFood, PlanRecipe } from './types';

const basic = (id: string, role: FoodRole, grams: number): PlanFood => ({
  kind: 'food',
  role,
  grams,
  food: BASIC_FOODS.find((c) => c.food.id === BASIC_PREFIX + id)!.food,
});
const recipe = (id: string, grams: number): Recipe => ({
  id,
  name: id,
  servings: 1,
  updatedAt: '',
  ingredients: [{ id: `${id}-1`, food: basic('skyr', 'protein', 0).food, grams, amount: grams, unit: 'g' }],
});
const catalog = buildCatalog({ foods: [], recipes: [], usage: {} });
const swaps = (item: PlanFood, extra: Partial<Parameters<typeof findSwaps>[1]> = {}) =>
  findSwaps(item, { ...catalog, exclusions: [], exclude: [], ...extra });

describe('sustituir', () => {
  const chicken = basic('chicken', 'protein', 160);

  it('ofrece el mismo papel e iguala la proteína en una fuente proteica', () => {
    const list = swaps(chicken);
    expect(list.length).toBeGreaterThan(5);
    expect(list.every((s) => s.item.role === 'protein')).toBe(true);
    const best = list[0];
    expect(Math.abs(best.delta.proteinG)).toBeLessThanOrEqual(3);
    expect(best.item.kind === 'food' && best.item.food.id).toBe(`${BASIC_PREFIX}turkey`);
  });
  it('iguala las calorías en el resto', () => {
    for (const s of swaps(basic('rice', 'carb', 200)).slice(0, 4)) expect(Math.abs(s.delta.kcal)).toBeLessThanOrEqual(20);
  });
  it('ordena de más a menos parecido y no repite lo que ya hay', () => {
    const cost = swaps(chicken).map(({ delta: d }) => Math.abs(d.kcal) + 4 * Math.abs(d.proteinG) + 4 * Math.abs(d.carbsG) + 9 * Math.abs(d.fatG));
    expect(cost).toEqual([...cost].sort((a, b) => a - b));
    const left = swaps(chicken, { exclude: [`${BASIC_PREFIX}turkey`] }).map((s) => s.item.kind === 'food' && s.item.food.id);
    expect(left).not.toContain(`${BASIC_PREFIX}turkey`);
    expect(left).not.toContain(chicken.food.id);
  });
  it('en el desayuno no empieza por pasta: primero lo que encaja en esa comida', () => {
    // El pan sin gluten va al final aunque sea de desayuno: tiene su propio test.
    const list = swaps(basic('oats', 'carb', 80), { meal: 'breakfast', exclude: [`${BASIC_PREFIX}gf-bread`] });
    const fits = list.map((s) => catalog.foods.find((c) => c.food.id === itemId(s.item))!.meals.includes('breakfast'));
    expect(fits[0]).toBe(true);
    expect(fits).toEqual([...fits].sort((a, b) => Number(b) - Number(a)));
  });
  it('el pan sin gluten no va por delante salvo que se pida', () => {
    const gf = `${BASIC_PREFIX}gf-bread`;
    const at = (exclusions: 'glutenFree'[]) =>
      swaps(basic('rice-cakes', 'carb', 63), { meal: 'breakfast', exclusions, limit: 99 }).findIndex((s) => itemId(s.item) === gf);
    expect(at([])).toBeGreaterThan(8);
    expect(at(['glutenFree'])).toBeLessThan(4);
  });
  it('respeta los filtros', () => {
    const list = swaps(chicken, { exclusions: ['vegetarian'] });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((s) => s.item.kind === 'food' && s.item.food.diet?.vegetarian)).toBe(true);
  });
  it('una receta se cambia por otra con raciones que igualan sus kcal', () => {
    const item: PlanRecipe = { kind: 'recipe', role: 'recipe', recipe: recipe('a', 400), portions: 1 };
    const [swap] = findSwaps(item, {
      foods: [],
      recipes: [recipe('a', 400), recipe('b', 200)].map((r) => ({ recipe: r, pinned: false, meals: [] })),
      exclusions: [],
      exclude: [],
    });
    expect(swap.item).toMatchObject({ kind: 'recipe', portions: 2, recipe: { id: 'b' } });
    expect(swap.delta.kcal).toBe(0);
  });
});

describe('cantidades y explicación', () => {
  it('huevos en unidades, lo demás en gramos', () => {
    const eggs = basic('eggs', 'protein', 100);
    expect(itemAmount(eggs)).toEqual({ amount: 2, unit: 'unit' });
    expect(withAmount(eggs, 3)).toMatchObject({ grams: 150 });
    expect(itemAmount(withAmount(basic('rice', 'carb', 200), 180))).toEqual({ amount: 180, unit: 'g' });
  });
  it('dice el papel y lo que aporta, con datos ciertos', () => {
    const { m } = getI18n('es');
    const half: PlanRecipe = { kind: 'recipe', role: 'recipe', recipe: recipe('batido', 200), portions: 0.5 };
    expect(explainItem(half, 'cut').map(m)).toContain('11 g de proteína');
    const text = (item: PlanFood, goal: 'cut' | 'bulk') => explainItem(item, goal).map(m);
    expect(text(basic('chicken', 'protein', 200), 'cut')).toEqual(['Fuente de proteína', 'muy magra', '62 g de proteína']);
    expect(text(basic('lentils', 'carb', 200), 'cut')).toEqual(['Base de carbohidratos', 'sacia: 16 g de fibra']);
    expect(text(basic('oats', 'carb', 80), 'bulk')).toContain('energía en poco volumen');
    expect(text(basic('olive-oil', 'fat', 10), 'cut')).toEqual(['Fuente de grasa']);
  });
});

describe('paso al diario', () => {
  it('crea entradas con cantidad, copia de nutrientes y orden, y omite lo que está a 0', () => {
    const shake: PlanRecipe = { kind: 'recipe', role: 'recipe', recipe: recipe('batido', 300), portions: 1.5 };
    const eggs = basic('eggs', 'protein', 100);
    let n = 0;
    const entries = planEntries(
      [
        { meal: 'breakfast', items: [eggs, basic('apple', 'fruit', 0)] },
        { meal: 'snack', items: [shake] },
      ],
      { date: '2026-12-22', now: new Date('2026-12-22T09:00:00Z'), newId: () => `m${++n}` },
    );
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ meal: 'breakfast', amount: 2, unit: 'unit', grams: 100, foodId: eggs.food.id, ...itemNutrients(eggs) });
    expect(entries[1]).toMatchObject({ meal: 'snack', recipeId: 'batido', amount: 1.5, unit: 'serving', ...itemNutrients(shake) });
    expect(entries[1].snapshot?.ingredients[0].grams).toBe(450);
    expect(entries[0].createdAt < entries[1].createdAt).toBe(true);
  });
});

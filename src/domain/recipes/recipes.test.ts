import { describe, expect, it } from '@jest/globals';

import type { Food } from '../foods/types';
import {
  buildRecipeEntry,
  buildSnapshot,
  parseSnapshot,
  type Recipe,
  recipePerServing,
  recipeTotals,
  scaleSnapshot,
  snapshotTotals,
  validateRecipe,
} from './recipes';

const food = (id: string, kcal: number, proteinG: number, extra: Partial<Food> = {}): Food => ({
  id,
  source: 'custom',
  sourceId: id,
  name: id,
  per100g: { kcal, proteinG, carbsG: 0, fatG: 0 },
  ...extra,
});

const recipe: Recipe = {
  id: 'r',
  name: 'Bol',
  servings: 2,
  updatedAt: '',
  ingredients: [
    { id: '1', food: food('whey', 400, 80, { servingG: 30, servingUnit: 'scoop' }), grams: 60, amount: 2, unit: 'scoop' },
    { id: '2', food: food('yogur', 60, 10, { servingG: 125, servingUnit: 'unit' }), grams: 125, amount: 1, unit: 'unit' },
    { id: '3', food: food('agua', 0, 0, { baseUnit: 'ml' }), grams: 200, amount: 200, unit: 'ml' },
  ],
};

describe('totales', () => {
  it('suma ingredientes en distintas unidades y divide por ración', () => {
    expect(recipeTotals(recipe)).toMatchObject({ kcal: 315, proteinG: 60.5 });
    expect(recipePerServing(recipe)).toMatchObject({ kcal: 158, proteinG: 30.3 });
  });

  it('redondea solo al final: diez ingredientes de 0,4 kcal son 4 kcal, no 0', () => {
    const ingredients = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      food: food(`f${i}`, 4, 0.4),
      grams: 10,
      amount: 10,
      unit: 'g' as const,
    }));
    expect(recipeTotals({ ingredients })).toMatchObject({ kcal: 4, proteinG: 0.4 });
  });
});

describe('copia para el diario', () => {
  it('1× es una ración; 0,5× y 1,5× escalan cantidades y nutrientes', () => {
    const one = buildSnapshot(recipe, 1);
    expect(one.ingredients.map((i) => i.amount)).toEqual([1, 0.5, 100]);
    expect(snapshotTotals(one).kcal).toBe(158);
    expect(snapshotTotals(scaleSnapshot(one, 0.5)).kcal).toBe(79);
    expect(snapshotTotals(scaleSnapshot(one, 1.5)).kcal).toBe(236);
  });

  it('el ajuste puntual cambia un ingrediente y se mantiene al escalar; 0 lo quita', () => {
    const one = buildSnapshot(recipe, 1);
    expect(scaleSnapshot(one, 1, { 0: 2 }).ingredients[0]).toMatchObject({ amount: 2, grams: 60 });
    expect(scaleSnapshot(one, 2, { 0: 2 }).ingredients[0]).toMatchObject({ amount: 4, grams: 120 });
    const entry = buildRecipeEntry({
      id: 'm',
      snapshot: scaleSnapshot(one, 1, { 0: 0 }),
      meal: 'snack',
      date: '2026-12-21',
      createdAt: '',
    });
    expect(entry.snapshot?.ingredients.map((i) => i.name)).toEqual(['yogur', 'agua']);
    expect(entry).toMatchObject({ kcal: 38, foodId: null, amount: 1, unit: 'serving' });
  });

  it('no cambia si después se modifica el alimento original', () => {
    const local = structuredClone(recipe);
    const snapshot = buildSnapshot(local, 1);
    local.ingredients[0].food.per100g.kcal = 9999;
    expect(snapshotTotals(snapshot).kcal).toBe(158);
  });

  it('lee su propio JSON y descarta el dañado', () => {
    const snapshot = buildSnapshot(recipe, 1);
    expect(parseSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
    for (const bad of [null, '', '{', '{}', '{"version":2}', JSON.stringify({ ...snapshot, portions: 0 })]) {
      expect(parseSnapshot(bad)).toBeUndefined();
    }
  });
});

describe('validateRecipe', () => {
  const ok = { name: ' Bol  de avena ', servings: '2', ingredients: [{ grams: 10 }] };
  it('acepta y normaliza', () => {
    expect(validateRecipe(ok)).toEqual({ ok: true, name: 'Bol de avena', servings: 2 });
  });
  it('exige nombre, raciones e ingredientes con cantidad', () => {
    const r = validateRecipe({ name: '', servings: '0', ingredients: [] });
    expect(r).toMatchObject({
      ok: false,
      errors: { name: { key: 'error.required' }, servings: { key: 'error.range' }, ingredients: { key: 'recipe.error.noIngredients' } },
    });
    expect(validateRecipe({ ...ok, ingredients: [{ grams: 0 }] })).toMatchObject({
      errors: { ingredients: { key: 'recipe.error.amounts' } },
    });
  });
});

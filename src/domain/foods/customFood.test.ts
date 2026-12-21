import { describe, expect, it } from '@jest/globals';

import { parseDecimal } from '../numbers';
import {
  type CustomFoodForm,
  customFoodToForm,
  EMPTY_CUSTOM_FOOD,
  isUserFood,
  matchOwnFoods,
  validateCustomFood,
} from './customFood';
import { amountUnits, defaultAmount, nutrientsForGrams, toBaseAmount } from './portion';
import type { StoredFood } from './types';

const form = (over: Partial<CustomFoodForm>): CustomFoodForm => ({ ...EMPTY_CUSTOM_FOOD, name: 'Whey', kcal: '400', ...over });

describe('parseDecimal', () => {
  it('acepta coma y punto, y miles según el idioma', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal('12.5')).toBe(12.5);
    expect(parseDecimal('1.500', ',')).toBe(1500);
    expect(parseDecimal('1,500', '.')).toBe(1500);
    expect(parseDecimal('1,500', ',')).toBe(1.5);
    expect(parseDecimal('0.125', ',')).toBe(0.125);
  });
  it('rechaza lo que no es un número positivo', () => {
    for (const bad of ['', 'abc', '-5', '1e3', '1,2,3', 'Infinity']) expect(parseDecimal(bad)).toBeNull();
  });
});

describe('validateCustomFood', () => {
  it('por 100 g se guarda tal cual', () => {
    const r = validateCustomFood(form({ protein: '80', servingKind: 'scoop', servingSize: '30' }));
    expect(r).toMatchObject({
      ok: true,
      food: { per100g: { kcal: 400, proteinG: 80, carbsG: 0, fatG: 0 }, servingG: 30, servingUnit: 'scoop', baseUnit: 'g' },
    });
  });

  it('por ración se convierte y la ración vuelve a dar lo escrito', () => {
    const r = validateCustomFood(form({ basis: 'perServing', servingKind: 'scoop', servingSize: '33', kcal: '127', protein: '25,1' }));
    if (!r.ok) throw new Error('debería ser válido');
    expect(nutrientsForGrams(r.food.per100g, 33)).toMatchObject({ kcal: 127, proteinG: 25.1 });
  });

  it('los líquidos usan ml', () => {
    expect(validateCustomFood(form({ servingKind: 'ml', servingSize: '250', kcal: '46' }))).toMatchObject({
      food: { baseUnit: 'ml', servingUnit: 'serving' },
    });
  });

  it('rechaza campos vacíos y valores imposibles', () => {
    expect(validateCustomFood({ ...EMPTY_CUSTOM_FOOD, servingSize: '' })).toMatchObject({
      errors: { name: { key: 'error.required' }, kcal: { key: 'error.required' }, servingSize: { key: 'error.required' } },
    });
    expect(validateCustomFood(form({ kcal: '1200' }))).toMatchObject({ errors: { kcal: { key: 'error.maxPer100' } } });
    expect(validateCustomFood(form({ protein: '60', carbs: '60' }))).toMatchObject({
      errors: { fat: { key: 'error.macrosOver100' } },
    });
    expect(validateCustomFood(form({ servingSize: '0' })).ok).toBe(false);
  });

  it('ida y vuelta al editar', () => {
    const r = validateCustomFood(form({ basis: 'perServing', servingKind: 'unit', servingSize: '7', kcal: '10' }));
    if (!r.ok) throw new Error('debería ser válido');
    const food = { ...r.food, id: 'custom:u-1', source: 'custom' as const, sourceId: 'u-1' };
    const again = validateCustomFood(customFoodToForm(food, (n) => String(n).replace('.', ',')));
    expect(again).toEqual(r);
  });
});

describe('unidades', () => {
  const scoop = { servingG: 30, servingUnit: 'scoop' as const };
  it('convierte a gramos o ml', () => {
    expect(toBaseAmount(scoop, 1.5, 'scoop')).toBe(45);
    expect(toBaseAmount(scoop, 45, 'g')).toBe(45);
    expect(amountUnits(scoop)).toEqual(['scoop', 'g']);
    expect(amountUnits({ baseUnit: 'ml' })).toEqual(['ml']);
    expect(defaultAmount(scoop)).toEqual({ amount: 1, unit: 'scoop' });
    expect(defaultAmount({})).toEqual({ amount: 100, unit: 'g' });
  });
});

describe('búsqueda de alimentos propios', () => {
  const stored = (id: string, name: string, brand?: string): StoredFood => ({
    id: `custom:${id}`,
    source: 'custom',
    sourceId: id,
    name,
    brand,
    isFavorite: false,
    per100g: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  });
  const foods = [stored('u-1', 'Plátano', 'Canarias'), stored('u-2', 'Whey vainilla'), stored('builtin-water', 'Agua')];

  it('ignora tildes y exige todas las palabras', () => {
    expect(matchOwnFoods(foods, 'platano canarias').map((f) => f.sourceId)).toEqual(['u-1']);
    expect(matchOwnFoods(foods, 'platano whey')).toEqual([]);
    expect(matchOwnFoods(foods, '')).toEqual([]);
  });
  it('el agua se encuentra en los dos idiomas y no cuenta como alimento del usuario', () => {
    expect(matchOwnFoods(foods, 'water').map((f) => f.sourceId)).toEqual(['builtin-water']);
    expect(foods.filter(isUserFood)).toHaveLength(2);
  });
});

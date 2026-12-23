import { expect, it } from '@jest/globals';

import type { DietPlan, PlanItem } from '@/domain/diet/types';
import type { StoredFood } from '@/domain/foods/types';

import { buildShoppingList, shoppingAmount } from './shopping';

const food = (id: string, extra: Partial<StoredFood> = {}): StoredFood => ({
  id,
  source: 'custom',
  sourceId: id,
  name: id,
  per100g: { kcal: 100, proteinG: 10, carbsG: 10, fatG: 1 },
  isFavorite: false,
  ...extra,
});
const oats = food('oats');
const egg = food('egg', { servingUnit: 'unit', servingG: 60 });
const item = (f: StoredFood, grams: number, role: 'carb' | 'protein' = 'carb'): PlanItem => ({ kind: 'food', role, food: f, grams });

const plan: DietPlan = {
  meals: [
    { slot: 'breakfast', pinned: false, items: [item(oats, 60), item(egg, 120, 'protein')] },
    {
      slot: 'dinner',
      pinned: false,
      items: [
        {
          kind: 'recipe',
          role: 'recipe',
          portions: 1,
          recipe: {
            id: 'r',
            name: 'Tortitas',
            servings: 2,
            updatedAt: '',
            ingredients: [
              { id: '1', food: oats, grams: 80, amount: 80, unit: 'g' },
              { id: '2', food: food('milk', { baseUnit: 'ml' }), grams: 400, amount: 400, unit: 'ml' },
              { id: '3', food: food('custom:builtin-water', { baseUnit: 'ml' }), grams: 100, amount: 100, unit: 'ml' },
            ],
          },
        },
      ],
    },
  ],
};

it('suma alimentos y recetas, multiplica por los días y no pide comprar agua', () => {
  let n = 0;
  const list = buildShoppingList(plan, 7, () => `s${n++}`);
  expect(list.map((i) => [i.name, i.group, i.quantity, shoppingAmount(i)])).toEqual([
    ['oats', 'carb', 700, { amount: 700, unit: 'g' }],
    ['egg', 'protein', 840, { amount: 14, unit: 'unit' }],
    ['milk', 'other', 1400, { amount: 1.4, unit: 'l' }],
  ]);
  expect(list.every((i) => i.fromPlan && !i.checked)).toBe(true);
});
it('redondea las piezas hacia arriba', () => {
  const [one] = buildShoppingList({ meals: [{ slot: 'lunch', pinned: false, items: [item(egg, 90)] }] }, 1, () => 's');
  expect(one.pieces).toBe(2);
});

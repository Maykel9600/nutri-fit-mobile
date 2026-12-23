/** Lista de la compra a partir del plan de comidas. TypeScript puro. */
import type { DietPlan, FoodRole } from '@/domain/diet/types';
import { baseUnitOf } from '@/domain/foods/portion';
import type { AmountUnit, BaseUnit, Food } from '@/domain/foods/types';

export const SHOPPING_GROUPS = ['protein', 'carb', 'veg', 'fruit', 'fat', 'other'] as const;
export type ShoppingGroup = (typeof SHOPPING_GROUPS)[number];

export interface ShoppingItem {
  id: string;
  name: string;
  /** Alimento de origen: permite traducir los incluidos con la app. */
  foodId?: string;
  group: ShoppingGroup;
  /** En la unidad base; ausente en lo que se apunta a mano. */
  quantity?: number;
  baseUnit?: BaseUnit;
  /** Piezas, si el alimento se cuenta por unidades. */
  pieces?: number;
  checked: boolean;
  fromPlan: boolean;
}

export const SHOPPING_DAYS = [1, 3, 7] as const;

/** Suma lo que se repite entre comidas y recetas, para `days` días del mismo plan. */
export function buildShoppingList(plan: DietPlan, days: number, newId: () => string): ShoppingItem[] {
  const totals = new Map<string, { food: Food; grams: number; role?: FoodRole }>();
  const add = (food: Food, grams: number, role?: FoodRole) => {
    const t = totals.get(food.id) ?? { food, grams: 0 };
    totals.set(food.id, { food, grams: t.grams + grams, role: t.role ?? role });
  };
  for (const item of plan.meals.flatMap((m) => m.items)) {
    if (item.kind === 'food') add(item.food, item.grams, item.role);
    else for (const i of item.recipe.ingredients) add(i.food, (i.grams * item.portions) / Math.max(1, item.recipe.servings));
  }
  return [...totals.values()]
    .filter((t) => t.food.id !== 'custom:builtin-water')
    .map(({ food, grams, role }): ShoppingItem => {
      const quantity = Math.round(grams * days);
      const counted = food.servingUnit === 'unit' && !!food.servingG;
      return {
        id: newId(),
        name: food.brand ? `${food.name} (${food.brand})` : food.name,
        foodId: food.id,
        group: role ?? 'other',
        quantity,
        baseUnit: baseUnitOf(food),
        ...(counted ? { pieces: Math.ceil((grams * days) / food.servingG! - 0.01) } : {}),
        checked: false,
        fromPlan: true,
      };
    });
}

/** «6 unidades», «1,2 kg» o «750 ml»: como se compra, no como se pesa. */
export function shoppingAmount(i: ShoppingItem): { amount: number; unit: AmountUnit | 'kg' | 'l' } | undefined {
  if (i.pieces) return { amount: i.pieces, unit: 'unit' };
  if (!i.quantity) return undefined;
  const unit = i.baseUnit ?? 'g';
  if (i.quantity >= 1000) return { amount: Math.round(i.quantity / 100) / 10, unit: unit === 'g' ? 'kg' : 'l' };
  return { amount: i.quantity, unit };
}

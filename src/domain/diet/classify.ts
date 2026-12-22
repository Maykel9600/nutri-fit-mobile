/** Qué papel puede tener un alimento en una comida, cuándo encaja y en qué cantidades. */
import type { MealType } from '@/domain/diary/types';
import type { Food } from '@/domain/foods/types';
import type { Recipe } from '@/domain/recipes/recipes';
import { recipePerServing } from '@/domain/recipes/recipes';

import type { Exclusion, FoodRole, Origin } from './types';

const MAIN: readonly MealType[] = ['lunch', 'dinner'];
const LIGHT: readonly MealType[] = ['breakfast', 'snack'];

/** Apto solo si CONSTA que cumple todos los filtros: sin dato, no se propone. */
export const foodFits = (food: Pick<Food, 'diet'>, exclusions: readonly Exclusion[]): boolean =>
  exclusions.every((e) => food.diet?.[e] === true);

export const recipeFits = (recipe: Pick<Recipe, 'ingredients'>, exclusions: readonly Exclusion[]): boolean =>
  recipe.ingredients.every((i) => i.food.id === 'custom:builtin-water' || foodFits(i.food, exclusions));

/** Los macros explican las calorías (4/4/9). Descarta datos erróneos de las APIs y el alcohol. */
export function isConsistent({ per100g: n }: Pick<Food, 'per100g'>): boolean {
  const fromMacros = n.proteinG * 4 + n.carbsG * 4 + n.fatG * 9;
  return Math.abs(fromMacros - n.kcal) <= Math.max(15, n.kcal * 0.2);
}

/** Parte de la energía que aporta cada macro (0–1). */
export function energyShares({ per100g: n }: Pick<Food, 'per100g'>) {
  const kcal = Math.max(1, n.kcal);
  return { protein: (n.proteinG * 4) / kcal, carbs: (n.carbsG * 4) / kcal, fat: (n.fatG * 9) / kcal };
}

/**
 * Papel de un alimento que no es del catálogo incluido, solo por sus macros. `null` si no encaja con
 * claridad (salsas, bollería, bebidas azucaradas…): mejor no proponerlo que forzarlo.
 */
export function classifyFood(food: Food, origin: Origin, usedIn: readonly MealType[] = []): FoodRole | null {
  const { kcal, proteinG, carbsG, fatG, fiberG } = food.per100g;
  if (kcal < 10 || !isConsistent(food)) return null;
  const share = energyShares(food);
  // El formulario de alimento propio no pide fibra: ahí no se puede exigir.
  const hasFiber = (min: number) => (fiberG === undefined ? origin === 'own' : fiberG >= min);

  if (kcal < 50 && proteinG < 3.5 && fatG < 1.5 && share.protein >= 0.15 && carbsG < 10 && hasFiber(1)) return 'veg';
  if (share.protein >= 0.35 && proteinG >= 3.5) return 'protein';
  if (share.protein >= 0.3 && proteinG >= 10) return 'protein';
  if (share.fat >= 0.65 && fatG >= 8) return 'fat';
  if (share.fat > 0.25) return null;
  if (kcal <= 100 && carbsG >= 5 && carbsG <= 25 && proteinG >= 0.2 && share.protein < 0.15 && hasFiber(1)) {
    // Una patata cocida y un plátano tienen casi los mismos macros: decide cuándo se come.
    const main = usedIn.some((m) => MAIN.includes(m)) && !usedIn.some((m) => LIGHT.includes(m));
    return main ? 'carb' : 'fruit';
  }
  if (share.carbs >= 0.55 && kcal >= 60 && proteinG >= 1.5 && hasFiber(0.3)) return 'carb';
  return null;
}

/** Comidas en las que encaja: donde el usuario ya lo ha registrado o, si no, por sus macros. */
export function mealsForFood(food: Food, role: FoodRole, usedIn: readonly MealType[]): readonly MealType[] {
  if (usedIn.length > 0) return usedIn;
  const { kcal, proteinG, carbsG, fatG, fiberG = 0 } = food.per100g;
  switch (role) {
    case 'protein':
      return food.baseUnit === 'ml' || proteinG >= 60 || (carbsG >= 2 && proteinG < 15) ? LIGHT : MAIN;
    case 'carb':
      if (kcal < 200) return MAIN;
      if (fiberG >= 5) return LIGHT;
      // En seco no se distingue un arroz crudo de unos cereales: no se propone hasta que se use.
      return kcal < 300 ? ['breakfast', 'snack', 'dinner'] : [];
    case 'veg':
      return MAIN;
    case 'fruit':
      return LIGHT;
    case 'fat':
      return fatG >= 90 ? ['breakfast', 'lunch', 'dinner'] : LIGHT;
  }
}

/** Un batido (la mitad o más del peso es líquido) va a desayuno o merienda; lo demás, a comida o cena. */
export function mealsForRecipe(recipe: Pick<Recipe, 'ingredients'>, usedIn: readonly MealType[] = []): readonly MealType[] {
  if (usedIn.length > 0) return usedIn;
  const total = recipe.ingredients.reduce((a, i) => a + i.grams, 0);
  const liquid = recipe.ingredients.reduce((a, i) => a + (i.food.baseUnit === 'ml' ? i.grams : 0), 0);
  return liquid >= total * 0.4 ? LIGHT : MAIN;
}

/** Sin energía apenas (agua, infusiones) no aporta nada a un reparto por macros. */
export const isUsableRecipe = (r: Recipe) => r.ingredients.length > 0 && recipePerServing(r).kcal >= 50;

export const isCountable = (food: Pick<Food, 'servingUnit' | 'servingG'>): boolean =>
  (food.servingUnit === 'unit' || food.servingUnit === 'scoop') && (food.servingG ?? 0) > 0;

const range = (min: number, max: number, step: number) =>
  Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => min + i * step);

function limits(food: Food, role: FoodRole): [min: number, max: number, step: number] {
  const { kcal, proteinG, fatG, fiberG = 0 } = food.per100g;
  switch (role) {
    case 'protein':
      if (kcal >= 300) return [20, 60, 5];
      if (proteinG < 14 && fatG < 8) return [100, 300, 25];
      return energyShares(food).fat > 0.5 ? [60, 200, 10] : [80, 280, 10];
    case 'carb':
      if (kcal >= 200) return [20, 120, 5];
      return fiberG >= 6 ? [60, 250, 10] : [60, 350, 10]; // legumbres: raciones más contenidas
    case 'veg':
      return [100, 300, 50];
    case 'fruit':
      return [80, 250, 10];
    case 'fat':
      if (fatG >= 80) return [5, 25, 5];
      return fatG >= 35 ? [10, 50, 5] : [30, 100, 10];
  }
}

/** Cantidades realistas (g o ml), de menor a mayor. Lo que se cuenta va en unidades enteras. */
export function amountOptions(food: Food, role: FoodRole): number[] {
  const [min, max, step] = limits(food, role);
  if (!isCountable(food)) return range(min, max, step);
  const size = food.servingG!;
  const first = Math.max(1, Math.ceil(min / size));
  const last = Math.min(Math.floor(max / size), role === 'protein' ? 3 : 8);
  return Array.from({ length: Math.max(1, last - first + 1) }, (_, i) => (first + i) * size);
}

export const RECIPE_PORTIONS = [0.5, 1, 1.5, 2] as const;

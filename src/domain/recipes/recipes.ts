/**
 * Recetas y presets reutilizables. TypeScript puro: sin React ni SQLite.
 *
 * Una receta apunta a alimentos vivos (si corriges un alimento, la receta se actualiza). Al
 * registrarla en el diario se congela en un `RecipeSnapshot`, que ya no depende de nada.
 */
import type { MealEntry, MealType } from '@/domain/diary/types';
import { exactNutrients, type PortionNutrients, roundNutrients } from '@/domain/foods/portion';
import type { AmountUnit, BaseUnit, Food, NutrientsPer100g } from '@/domain/foods/types';
import { msg, type Msg } from '@/domain/message';
import { type DecimalSeparator, parseDecimal, round1 } from '@/domain/numbers';

export const RECIPE_LIMITS = { nameMax: 60, servingsMin: 1, servingsMax: 50, portionsMin: 0.1, portionsMax: 20, ingredients: 40 } as const;
export const MAX_INGREDIENT_AMOUNT = 5000;

/** Escalas rápidas al registrar: 1× es una ración. */
export const QUICK_SCALES = [0.5, 1, 1.5, 2] as const;

export interface RecipeIngredient {
  id: string;
  food: Food;
  /** Cantidad en la unidad base del alimento (g o ml), para la receta entera. */
  grams: number;
  /** Cantidad y unidad que eligió el usuario («1 scoop»). */
  amount: number;
  unit: AmountUnit;
}

export interface Recipe {
  id: string;
  name: string;
  /** Raciones que salen de la receta completa. */
  servings: number;
  ingredients: RecipeIngredient[];
  updatedAt: string;
}

export interface SnapshotIngredient {
  foodId: string;
  name: string;
  per100g: NutrientsPer100g;
  baseUnit: BaseUnit;
  grams: number;
  amount: number;
  unit: AmountUnit;
}

/** Copia inmutable de lo que se comió: ingredientes con SUS cantidades y valores en ese momento. */
export interface RecipeSnapshot {
  version: 1;
  name: string;
  portions: number;
  ingredients: SnapshotIngredient[];
}

interface Weighed {
  per100g: NutrientsPer100g;
  grams: number;
}

const ZERO: PortionNutrients = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

/** Suma exacta y un único redondeo al final. */
function total(items: readonly Weighed[], factor = 1): PortionNutrients {
  const sum = items.reduce((acc, i) => {
    const n = exactNutrients(i.per100g, i.grams * factor);
    return {
      kcal: acc.kcal + n.kcal,
      proteinG: acc.proteinG + n.proteinG,
      carbsG: acc.carbsG + n.carbsG,
      fatG: acc.fatG + n.fatG,
    };
  }, ZERO);
  // La fibra de una receta solo se da si consta en todos sus ingredientes.
  const known = items.every((i) => i.per100g.fiberG !== undefined || i.grams === 0);
  const fiberG = items.reduce((a, i) => a + ((i.per100g.fiberG ?? 0) * i.grams * factor) / 100, 0);
  return roundNutrients(known && items.length > 0 ? { ...sum, fiberG } : sum);
}

const weigh = (ingredients: readonly RecipeIngredient[]): Weighed[] =>
  ingredients.map((i) => ({ per100g: i.food.per100g, grams: i.grams }));

export const recipeTotals = (r: Pick<Recipe, 'ingredients'>) => total(weigh(r.ingredients));

export const recipePerServing = (r: Pick<Recipe, 'ingredients' | 'servings'>) =>
  total(weigh(r.ingredients), 1 / Math.max(1, r.servings));

export const snapshotTotals = (s: Pick<RecipeSnapshot, 'ingredients'>) => total(s.ingredients);

const foodLabel = (f: Pick<Food, 'name' | 'brand'>) => (f.brand ? `${f.name} (${f.brand})` : f.name);
const round2 = (n: number) => Math.round(n * 100) / 100;

const scaleIngredient = (i: SnapshotIngredient, f: number): SnapshotIngredient => ({
  ...i,
  grams: round2(i.grams * f),
  amount: round2(i.amount * f),
});

/** Congela `portions` raciones de la receta. */
export function buildSnapshot(recipe: Pick<Recipe, 'name' | 'servings' | 'ingredients'>, portions: number): RecipeSnapshot {
  const f = portions / Math.max(1, recipe.servings);
  return {
    version: 1,
    name: recipe.name,
    portions,
    ingredients: recipe.ingredients.map((i) =>
      scaleIngredient(
        {
          foodId: i.food.id,
          name: foodLabel(i.food),
          per100g: { ...i.food.per100g },
          baseUnit: i.food.baseUnit ?? 'g',
          grams: i.grams,
          amount: i.amount,
          unit: i.unit,
        },
        f,
      ),
    ),
  };
}

/**
 * Lleva la copia a otro número de raciones. `factors` son ajustes puntuales por ingrediente
 * (2 = el doble de lo que tocaría, 0 = no llevaba). Siempre se parte de la copia original,
 * así que cambiar varias veces no acumula redondeos.
 */
export function scaleSnapshot(
  s: RecipeSnapshot,
  portions: number,
  factors: Readonly<Record<number, number>> = {},
): RecipeSnapshot {
  const f = portions / s.portions;
  return { ...s, portions, ingredients: s.ingredients.map((i, idx) => scaleIngredient(i, f * (factors[idx] ?? 1))) };
}

export function buildRecipeEntry(input: {
  id: string;
  recipeId?: string;
  snapshot: RecipeSnapshot;
  meal: MealType;
  date: string;
  createdAt: string;
}): MealEntry {
  const ingredients = input.snapshot.ingredients.filter((i) => i.grams > 0);
  const snapshot = { ...input.snapshot, ingredients };
  return {
    id: input.id,
    date: input.date,
    meal: input.meal,
    foodId: null,
    recipeId: input.recipeId,
    foodName: snapshot.name,
    grams: Math.max(0.1, round1(ingredients.reduce((a, i) => a + i.grams, 0))),
    baseUnit: 'g',
    amount: snapshot.portions,
    unit: 'serving',
    ...snapshotTotals(snapshot),
    snapshot,
    createdAt: input.createdAt,
  };
}

export type NumberResult = { ok: true; value: number } | { ok: false; error: Msg };

export function parseNumberInRange(raw: string, min: number, max: number, decimal: DecimalSeparator = ','): NumberResult {
  if (!raw.trim()) return { ok: false, error: msg('error.required') };
  const n = parseDecimal(raw, decimal);
  if (n === null) return { ok: false, error: msg('error.number') };
  if (n < min || n > max) return { ok: false, error: msg('error.range', { min, max }) };
  return { ok: true, value: round2(n) };
}

export interface RecipeErrors {
  name?: Msg;
  servings?: Msg;
  ingredients?: Msg;
}

export function validateRecipe(
  input: { name: string; servings: string; ingredients: readonly { grams: number }[] },
  decimal: DecimalSeparator = ',',
): { ok: true; name: string; servings: number } | { ok: false; errors: RecipeErrors } {
  const errors: RecipeErrors = {};
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) errors.name = msg('error.required');
  else if (name.length > RECIPE_LIMITS.nameMax) errors.name = msg('error.maxChars', { max: RECIPE_LIMITS.nameMax });

  const servings = parseNumberInRange(input.servings, RECIPE_LIMITS.servingsMin, RECIPE_LIMITS.servingsMax, decimal);
  if (!servings.ok) errors.servings = servings.error;

  if (input.ingredients.length === 0) errors.ingredients = msg('recipe.error.noIngredients');
  else if (input.ingredients.length > RECIPE_LIMITS.ingredients) {
    errors.ingredients = msg('recipe.error.tooMany', { max: RECIPE_LIMITS.ingredients });
  } else if (input.ingredients.some((i) => !(i.grams > 0))) errors.ingredients = msg('recipe.error.amounts');

  if (Object.keys(errors).length > 0 || !servings.ok) return { ok: false, errors };
  return { ok: true, name, servings: servings.value };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lee la copia guardada como JSON; `undefined` si no es válida (nunca rompe el diario). */
export function parseSnapshot(json: string | null): RecipeSnapshot | undefined {
  if (!json) return undefined;
  try {
    const s = JSON.parse(json) as RecipeSnapshot;
    const ok =
      s?.version === 1 &&
      typeof s.name === 'string' &&
      isNum(s.portions) &&
      s.portions > 0 &&
      Array.isArray(s.ingredients) &&
      s.ingredients.every(
        (i) =>
          typeof i?.name === 'string' &&
          isNum(i.grams) &&
          isNum(i.amount) &&
          isNum(i.per100g?.kcal) &&
          isNum(i.per100g.proteinG) &&
          isNum(i.per100g.carbsG) &&
          isNum(i.per100g.fatG),
      );
    return ok ? s : undefined;
  } catch {
    return undefined;
  }
}

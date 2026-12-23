import { BASIC_ENGLISH } from '../diet/basicFoods';
import { msg, type Msg } from '../message';
import { type DecimalSeparator, parseDecimal } from '../numbers';
import type { DietInfo, Food, ServingUnit, StoredFood } from './types';

/** `g` y `ml`: ración pesada o medida; `unit` y `scoop`: pieza o cacito con un peso configurable. */
export type ServingKind = 'g' | 'ml' | 'unit' | 'scoop';
export type NutrientBasis = 'per100' | 'perServing';

export interface CustomFoodForm {
  name: string;
  brand: string;
  servingKind: ServingKind;
  servingSize: string;
  basis: NutrientBasis;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  diet: DietInfo;
}

export type CustomFoodErrors = Partial<Record<keyof CustomFoodForm, Msg>>;

export const EMPTY_CUSTOM_FOOD: CustomFoodForm = {
  name: '',
  brand: '',
  servingKind: 'g',
  servingSize: '100',
  basis: 'per100',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
  fiber: '',
  diet: {},
};

export const CUSTOM_FOOD_LIMITS = { nameMax: 80, servingMin: 0.5, servingMax: 2000, kcalPer100: 900 } as const;

/** Tamaño propuesto al cambiar de tipo de porción. */
export const DEFAULT_SERVING: Record<ServingKind, string> = { g: '100', ml: '250', unit: '125', scoop: '30' };

/** Conserva precisión suficiente para que «por ración» vuelva a mostrar lo que se escribió. */
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

export type CustomFoodResult =
  | { ok: true; food: Omit<Food, 'id' | 'source' | 'sourceId'> }
  | { ok: false; errors: CustomFoodErrors };

export function validateCustomFood(form: CustomFoodForm, decimal: DecimalSeparator = ','): CustomFoodResult {
  const errors: CustomFoodErrors = {};

  const name = form.name.trim().replace(/\s+/g, ' ');
  if (!name) errors.name = msg('error.required');
  else if (name.length > CUSTOM_FOOD_LIMITS.nameMax) errors.name = msg('error.maxChars', { max: CUSTOM_FOOD_LIMITS.nameMax });

  const size = parseDecimal(form.servingSize, decimal);
  if (size === null) errors.servingSize = msg(form.servingSize.trim() ? 'error.number' : 'error.required');
  else if (size < CUSTOM_FOOD_LIMITS.servingMin || size > CUSTOM_FOOD_LIMITS.servingMax) {
    errors.servingSize = msg('error.range', { min: CUSTOM_FOOD_LIMITS.servingMin, max: CUSTOM_FOOD_LIMITS.servingMax });
  }

  // Factor para pasar lo escrito a valores por 100 g/ml.
  const factor = form.basis === 'per100' ? 1 : size && size > 0 ? 100 / size : 1;

  const nutrient = (field: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber', max: number, required: boolean) => {
    if (!form[field].trim()) {
      if (required) errors[field] = msg('error.required');
      return 0;
    }
    const n = parseDecimal(form[field], decimal);
    if (n === null) {
      errors[field] = msg('error.number');
      return 0;
    }
    const per100 = round4(n * factor);
    if (per100 > max + 0.01) errors[field] = msg('error.maxPer100', { max });
    return per100;
  };

  const kcal = nutrient('kcal', CUSTOM_FOOD_LIMITS.kcalPer100, true);
  const proteinG = nutrient('protein', 100, false);
  const carbsG = nutrient('carbs', 100, false);
  const fatG = nutrient('fat', 100, false);
  const fiberG = nutrient('fiber', 100, false);
  // Los líquidos densos pesan más de 100 g por 100 ml: la suma solo se comprueba en gramos.
  if (form.servingKind !== 'ml' && !errors.protein && !errors.carbs && !errors.fat && proteinG + carbsG + fatG > 100.5) {
    errors.fat = msg('error.macrosOver100');
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const servingUnit: ServingUnit = form.servingKind === 'unit' || form.servingKind === 'scoop' ? form.servingKind : 'serving';
  return {
    ok: true,
    food: {
      name,
      brand: form.brand.trim() || undefined,
      per100g: { kcal, proteinG, carbsG, fatG, ...(form.fiber.trim() ? { fiberG } : {}) },
      servingG: size!,
      baseUnit: form.servingKind === 'ml' ? 'ml' : 'g',
      servingUnit,
      diet: form.diet,
    },
  };
}

/** Rellena el formulario para editar; siempre por 100 g/ml, que es como se guarda. */
export function customFoodToForm(food: Food, fmt: (n: number) => string): CustomFoodForm {
  const unit = food.servingUnit ?? 'serving';
  return {
    name: food.name,
    brand: food.brand ?? '',
    servingKind: unit === 'serving' ? (food.baseUnit ?? 'g') : unit,
    servingSize: fmt(food.servingG ?? 100),
    basis: 'per100',
    kcal: fmt(food.per100g.kcal),
    protein: fmt(food.per100g.proteinG),
    carbs: fmt(food.per100g.carbsG),
    fat: fmt(food.per100g.fatG),
    fiber: food.per100g.fiberG === undefined ? '' : fmt(food.per100g.fiberG),
    diet: food.diet ?? {},
  };
}

/** Creado por el usuario: ni de ejemplo (`custom:demo-*`) ni incluido con la app (`custom:builtin-*`). */
export const isUserFood = (f: Pick<Food, 'source' | 'sourceId'>) =>
  f.source === 'custom' && !/^(demo|builtin)-/.test(f.sourceId);

/** Quita tildes y mayúsculas: «platano» encuentra «Plátano». */
export const foldText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Los alimentos incluidos con la app se encuentran en los dos idiomas. */
const ALIASES: Record<string, string> = { ...BASIC_ENGLISH, 'custom:builtin-water': 'agua water' };

/** Alimentos propios y favoritos que contienen todas las palabras buscadas (nombre o marca). */
export function matchOwnFoods(foods: readonly StoredFood[], query: string): StoredFood[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return foods.filter((f) => {
    const text = foldText(`${f.name} ${f.brand ?? ''} ${ALIASES[f.id] ?? ''}`);
    return words.every((w) => text.includes(w));
  });
}

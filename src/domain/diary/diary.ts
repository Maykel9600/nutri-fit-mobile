import { nutrientsForGrams, type PortionNutrients } from '@/domain/foods/portion';
import type { Food } from '@/domain/foods/types';
import type { MacroTargets } from '@/domain/nutrition/types';

import { MEALS, type MealEntry, type MealType } from './types';

export const MIN_GRAMS = 1;
export const MAX_GRAMS = 2000;

const round1 = (n: number) => Math.round(n * 10) / 10;

export const EMPTY_TOTALS: PortionNutrients = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

export function sumNutrients(items: readonly PortionNutrients[]): PortionNutrients {
  const t = items.reduce(
    (acc, e) => ({
      kcal: acc.kcal + e.kcal,
      proteinG: acc.proteinG + e.proteinG,
      carbsG: acc.carbsG + e.carbsG,
      fatG: acc.fatG + e.fatG,
    }),
    EMPTY_TOTALS,
  );
  return { kcal: Math.round(t.kcal), proteinG: round1(t.proteinG), carbsG: round1(t.carbsG), fatG: round1(t.fatG) };
}

export interface MealGroup {
  meal: MealType;
  entries: MealEntry[];
  totals: PortionNutrients;
}

/** Agrupa por comida en el orden del día; incluye comidas vacías para poder añadir. */
export function groupByMeal(entries: readonly MealEntry[]): MealGroup[] {
  return MEALS.map(({ value }) => {
    const list = entries
      .filter((e) => e.meal === value)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { meal: value, entries: list, totals: sumNutrients(list) };
  });
}

export interface Progress {
  consumed: number;
  target: number;
  /** Negativo si se ha superado el objetivo. */
  remaining: number;
  /** 0–1, recortado para barras de progreso. */
  ratio: number;
  over: boolean;
}

export function progress(consumed: number, target: number): Progress {
  const ratio = target > 0 ? consumed / target : 0;
  return {
    consumed,
    target,
    remaining: round1(target - consumed),
    ratio: Math.min(1, Math.max(0, ratio)),
    over: target > 0 && consumed > target,
  };
}

export function dayProgress(totals: PortionNutrients, targets: MacroTargets) {
  return {
    kcal: progress(totals.kcal, targets.kcal),
    protein: progress(totals.proteinG, targets.proteinG),
    carbs: progress(totals.carbsG, targets.carbsG),
    fat: progress(totals.fatG, targets.fatG),
  };
}

/** Comida sugerida según la hora (horarios habituales en España). */
export function suggestMeal(hour: number): MealType {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 20) return 'snack';
  return 'dinner';
}

export type GramsResult = { ok: true; grams: number } | { ok: false; error: string };

/** Valida la cantidad escrita por el usuario (acepta coma decimal). */
export function parseGrams(text: string): GramsResult {
  const clean = text.trim().replace(',', '.');
  if (!clean) return { ok: false, error: 'Indica la cantidad.' };
  if (!/^\d+(\.\d+)?$/.test(clean)) return { ok: false, error: 'Usa solo números, por ejemplo 125 o 12,5.' };
  const grams = Number(clean);
  if (grams < MIN_GRAMS) return { ok: false, error: `Mínimo ${MIN_GRAMS} g.` };
  if (grams > MAX_GRAMS) return { ok: false, error: `Máximo ${MAX_GRAMS} g por entrada.` };
  return { ok: true, grams: round1(grams) };
}

/** Cantidades rápidas: la ración de la fuente (si existe) y valores redondos. */
export function quickPortions(servingG?: number): { label: string; grams: number }[] {
  const base = [50, 100, 150, 200].map((g) => ({ label: `${g} g`, grams: g }));
  if (!servingG || servingG < MIN_GRAMS || servingG > MAX_GRAMS) return base;
  const serving = { label: `1 ración · ${round1(servingG).toLocaleString('es-ES')} g`, grams: round1(servingG) };
  return [serving, ...base.filter((p) => p.grams !== serving.grams)];
}

interface BuildEntryInput {
  id: string;
  food: Pick<Food, 'id' | 'name' | 'brand' | 'per100g'>;
  grams: number;
  meal: MealType;
  date: string;
  createdAt: string;
}

export function buildMealEntry({ id, food, grams, meal, date, createdAt }: BuildEntryInput): MealEntry {
  return {
    id,
    date,
    meal,
    foodId: food.id,
    foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
    grams,
    ...nutrientsForGrams(food.per100g, grams),
    createdAt,
  };
}

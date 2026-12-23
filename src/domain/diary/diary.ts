import { baseUnitOf, isBaseUnit, nutrientsForGrams, type PortionNutrients, toBaseAmount } from '@/domain/foods/portion';
import type { AmountUnit, Food } from '@/domain/foods/types';
import { msg, type Msg } from '@/domain/message';
import { type DecimalSeparator, parseDecimal, round1 } from '@/domain/numbers';
import type { MacroTargets } from '@/domain/nutrition/types';

import { MEALS, type MealEntry, type MealType } from './types';

export const MIN_GRAMS = 1;
export const MAX_GRAMS = 2000;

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

/** Referencia de la EFSA para adultos. */
export const FIBER_TARGET_G = 25;

/** Fibra del día y cuántos registros no la indican: sin ese dato, un total bajo engañaría. */
export function fiberSummary(items: readonly PortionNutrients[]): { grams: number; unknown: number } {
  return {
    grams: round1(items.reduce((a, i) => a + (i.fiberG ?? 0), 0)),
    unknown: items.filter((i) => i.fiberG === undefined).length,
  };
}

export interface MealGroup {
  meal: MealType;
  entries: MealEntry[];
  totals: PortionNutrients;
}

/** Agrupa por comida en el orden del día; incluye comidas vacías para poder añadir. */
export function groupByMeal(entries: readonly MealEntry[]): MealGroup[] {
  return MEALS.map((value) => {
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

export type AmountResult = { ok: true; amount: number; grams: number } | { ok: false; error: Msg };

/** Valida la cantidad escrita por el usuario y la pasa a la unidad base (g o ml). */
export function parseAmount(
  text: string,
  food: Pick<Food, 'servingG' | 'baseUnit' | 'servingUnit'>,
  unit: AmountUnit,
  decimal: DecimalSeparator = ',',
): AmountResult {
  if (!text.trim()) return { ok: false, error: msg('error.amountRequired') };
  const n = parseDecimal(text, decimal);
  if (n === null) return { ok: false, error: msg('error.amountNumber') };
  const amount = isBaseUnit(unit) ? round1(n) : Math.round(n * 100) / 100;
  const grams = toBaseAmount(food, amount, unit);
  const base = baseUnitOf(food);
  if (grams < MIN_GRAMS) return { ok: false, error: msg('error.amountMin', { min: MIN_GRAMS, unit: base }) };
  if (grams > MAX_GRAMS) return { ok: false, error: msg('error.amountMax', { max: MAX_GRAMS, unit: base }) };
  return { ok: true, amount, grams };
}

export interface QuickPortion {
  amount: number;
  unit: AmountUnit;
  grams: number;
}

/** Cantidades rápidas: la porción del alimento (si existe) y valores redondos en g o ml. */
export function quickPortions(food: Pick<Food, 'servingG' | 'baseUnit' | 'servingUnit'>): QuickPortion[] {
  const base = baseUnitOf(food);
  const round = [50, 100, 150, 200].map((g) => ({ amount: g, unit: base, grams: g }));
  const size = food.servingG;
  if (!size || size < MIN_GRAMS || size > MAX_GRAMS) return round;
  const serving = { amount: 1, unit: food.servingUnit ?? 'serving', grams: round1(size) };
  return [serving, ...round.filter((p) => p.grams !== serving.grams)];
}

interface BuildEntryInput {
  id: string;
  food: Pick<Food, 'id' | 'name' | 'brand' | 'per100g' | 'baseUnit'>;
  grams: number;
  amount?: number;
  unit?: AmountUnit;
  meal: MealType;
  date: string;
  createdAt: string;
}

export function buildMealEntry({ id, food, grams, amount, unit, meal, date, createdAt }: BuildEntryInput): MealEntry {
  return {
    id,
    date,
    meal,
    foodId: food.id,
    foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
    grams,
    baseUnit: food.baseUnit ?? 'g',
    ...(amount !== undefined && unit ? { amount, unit } : {}),
    ...nutrientsForGrams(food.per100g, grams),
    createdAt,
  };
}

/**
 * Edita una entrada. Si la cantidad no cambia se conservan sus nutrientes originales:
 * moverla de comida no debe recalcularla con un alimento que se corrigió después.
 */
export function editMealEntry(entry: MealEntry, next: MealEntry): MealEntry {
  if (next.grams !== entry.grams) return next;
  const { kcal, proteinG, carbsG, fatG, fiberG, foodName } = entry;
  return { ...next, kcal, proteinG, carbsG, fatG, fiberG, foodName };
}

export interface QuickForm {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export type QuickErrors = Partial<Record<keyof QuickForm, Msg>>;
const QUICK_LIMITS = { nameMax: 80, kcal: 5000, macro: 500 } as const;

/** Añadido rápido: solo las calorías son obligatorias; los macros vacíos cuentan como 0. */
export function validateQuick(
  form: QuickForm,
  decimal: DecimalSeparator = ',',
): { ok: true; name: string; nutrients: PortionNutrients } | { ok: false; errors: QuickErrors } {
  const errors: QuickErrors = {};
  const name = form.name.trim().replace(/\s+/g, ' ');
  if (name.length > QUICK_LIMITS.nameMax) errors.name = msg('error.maxChars', { max: QUICK_LIMITS.nameMax });
  const read = (field: 'kcal' | 'protein' | 'carbs' | 'fat', min: number, max: number) => {
    if (!form[field].trim()) {
      if (min > 0) errors[field] = msg('error.required');
      return 0;
    }
    const n = parseDecimal(form[field], decimal);
    if (n === null) errors[field] = msg('error.number');
    else if (n < min || n > max) errors[field] = msg('error.range', { min, max });
    return n ?? 0;
  };
  const kcal = Math.round(read('kcal', 1, QUICK_LIMITS.kcal));
  const proteinG = round1(read('protein', 0, QUICK_LIMITS.macro));
  const carbsG = round1(read('carbs', 0, QUICK_LIMITS.macro));
  const fatG = round1(read('fat', 0, QUICK_LIMITS.macro));
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, name, nutrients: { kcal, proteinG, carbsG, fatG } };
}

/** Copia entradas a otro día como registros nuevos, conservando sus valores y su orden. */
export function duplicateEntries(
  entries: readonly MealEntry[],
  target: { date: string; now: Date; newId: () => string },
): MealEntry[] {
  return [...entries]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((e, i) => ({
      ...e,
      id: target.newId(),
      date: target.date,
      createdAt: new Date(target.now.getTime() + i).toISOString(),
    }));
}

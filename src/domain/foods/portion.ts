import { round1 } from '../numbers';
import type { AmountUnit, BaseUnit, Food, NutrientsPer100g } from './types';

export interface PortionNutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Ausente cuando no consta: nunca se confunde con 0 g. */
  fiberG?: number;
}

/** Sin redondear: para sumar ingredientes sin acumular error de redondeo. */
export function exactNutrients(per100g: NutrientsPer100g, grams: number): PortionNutrients {
  const f = Math.max(0, grams) / 100;
  return {
    kcal: per100g.kcal * f,
    proteinG: per100g.proteinG * f,
    carbsG: per100g.carbsG * f,
    fatG: per100g.fatG * f,
    ...(per100g.fiberG === undefined ? {} : { fiberG: per100g.fiberG * f }),
  };
}

export const roundNutrients = (n: PortionNutrients): PortionNutrients => ({
  kcal: Math.round(n.kcal),
  proteinG: round1(n.proteinG),
  carbsG: round1(n.carbsG),
  fatG: round1(n.fatG),
  ...(n.fiberG === undefined ? {} : { fiberG: round1(n.fiberG) }),
});

/** Nutrientes de una cantidad concreta a partir de los valores por 100 g (o 100 ml). */
export const nutrientsForGrams = (per100g: NutrientsPer100g, grams: number): PortionNutrients =>
  roundNutrients(exactNutrients(per100g, grams));

type WithUnits = Pick<Food, 'baseUnit' | 'servingUnit' | 'servingG'>;

export const baseUnitOf = (food: WithUnits): BaseUnit => food.baseUnit ?? 'g';

export const isBaseUnit = (u: AmountUnit): u is BaseUnit => u === 'g' || u === 'ml';

/** Unidades en las que se puede indicar una cantidad: la porción (si tiene) y g o ml. */
export function amountUnits(food: WithUnits): AmountUnit[] {
  const base = baseUnitOf(food);
  return food.servingG && food.servingG > 0 ? [food.servingUnit ?? 'serving', base] : [base];
}

/** Pasa «2 scoops» a gramos (o ml). */
export function toBaseAmount(food: WithUnits, amount: number, unit: AmountUnit): number {
  return round1(isBaseUnit(unit) ? amount : amount * (food.servingG ?? 0));
}

/** Cantidad inicial razonable: una porción o, si no se conoce, 100 g/ml. */
export function defaultAmount(food: WithUnits): { amount: number; unit: AmountUnit } {
  const [unit] = amountUnits(food);
  return isBaseUnit(unit) ? { amount: 100, unit } : { amount: 1, unit };
}

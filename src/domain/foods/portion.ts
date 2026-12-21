import type { NutrientsPer100g } from './types';

export interface PortionNutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Nutrientes de una cantidad concreta a partir de los valores por 100 g. */
export function nutrientsForGrams(per100g: NutrientsPer100g, grams: number): PortionNutrients {
  const f = Math.max(0, grams) / 100;
  return {
    kcal: Math.round(per100g.kcal * f),
    proteinG: round1(per100g.proteinG * f),
    carbsG: round1(per100g.carbsG * f),
    fatG: round1(per100g.fatG * f),
  };
}

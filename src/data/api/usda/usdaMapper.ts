import type { Food } from '@/domain/foods/types';

import type { UsdaFoodNutrient, UsdaSearchFood } from './usdaTypes';

/** IDs de nutriente de FoodData Central. La energía puede venir como 1008 o como Atwater (2047/2048). */
export const USDA_NUTRIENT_IDS = {
  kcal: [1008, 2047, 2048],
  protein: [1003],
  carbs: [1005],
  fat: [1004],
  fiber: [1079],
} as const;

const KJ_PER_KCAL = 4.184;
const round1 = (n: number) => Math.round(n * 10) / 10;

function pick(nutrients: UsdaFoodNutrient[], ids: readonly number[]): UsdaFoodNutrient | undefined {
  for (const id of ids) {
    const n = nutrients.find((x) => x.nutrientId === id);
    if (n && typeof n.value === 'number' && Number.isFinite(n.value) && n.value >= 0) return n;
  }
  return undefined;
}

const valueOf = (nutrients: UsdaFoodNutrient[], ids: readonly number[]) => pick(nutrients, ids)?.value;

export function mapUsdaFood(f: UsdaSearchFood): Food | null {
  const energy = pick(f.foodNutrients ?? [], USDA_NUTRIENT_IDS.kcal);
  const kcal =
    energy?.value === undefined
      ? undefined
      : energy.unitName?.toLowerCase() === 'kj'
        ? energy.value / KJ_PER_KCAL
        : energy.value;
  const name = f.description?.trim();
  if (!f.fdcId || !name || kcal === undefined) return null;

  const nutrients = f.foodNutrients;
  const fiber = valueOf(nutrients, USDA_NUTRIENT_IDS.fiber);
  const unit = f.servingSizeUnit?.toLowerCase();

  return {
    id: `usda:${f.fdcId}`,
    source: 'usda',
    sourceId: String(f.fdcId),
    barcode: f.gtinUpc || undefined,
    name,
    brand: f.brandName || f.brandOwner || undefined,
    per100g: {
      kcal: Math.round(kcal),
      proteinG: round1(valueOf(nutrients, USDA_NUTRIENT_IDS.protein) ?? 0),
      carbsG: round1(valueOf(nutrients, USDA_NUTRIENT_IDS.carbs) ?? 0),
      fatG: round1(valueOf(nutrients, USDA_NUTRIENT_IDS.fat) ?? 0),
      ...(fiber !== undefined ? { fiberG: round1(fiber) } : {}),
    },
    servingG: f.servingSize && (unit === 'g' || unit === 'grm') ? f.servingSize : undefined,
  };
}

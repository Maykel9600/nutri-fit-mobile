import type { AmountUnit, BaseUnit } from '@/domain/foods/types';
import type { RecipeSnapshot } from '@/domain/recipes/recipes';

export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner';

/** Orden en el que se muestran las comidas del día. */
export const MEALS: readonly MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export const isMealType = (v: unknown): v is MealType => MEALS.some((m) => m === v);

/**
 * Entrada del diario: un alimento (`foodId`) o una receta (`snapshot`).
 * Guarda una copia de los nutrientes de esa cantidad: si el alimento o la receta
 * cambian después, el histórico no se altera.
 */
export interface MealEntry {
  id: string;
  /** Día local `YYYY-MM-DD`. */
  date: string;
  meal: MealType;
  foodId: string | null;
  foodName: string;
  /** Cantidad en la unidad base (g o ml). En recetas, la suma de sus ingredientes. */
  grams: number;
  baseUnit?: BaseUnit;
  /** Cantidad tal como se indicó («2 scoops»). Ausente en entradas de la v1.0.0. */
  amount?: number;
  unit?: AmountUnit;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Ausente si no consta. */
  fiberG?: number;
  /** Receta de origen; puede haberse borrado (la copia de `snapshot` sigue completa). */
  recipeId?: string;
  snapshot?: RecipeSnapshot;
  createdAt: string;
}

/** Calorías apuntadas a mano, sin alimento ni receta detrás. */
export const isQuickEntry = (e: Pick<MealEntry, 'foodId' | 'snapshot'>) => !e.foodId && !e.snapshot;

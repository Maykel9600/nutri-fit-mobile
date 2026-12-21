export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner';

/** Orden en el que se muestran las comidas del día. */
export const MEALS: readonly { value: MealType; label: string; short: string }[] = [
  { value: 'breakfast', label: 'Desayuno', short: 'Desayuno' },
  { value: 'lunch', label: 'Comida', short: 'Comida' },
  { value: 'snack', label: 'Merienda y snacks', short: 'Merienda' },
  { value: 'dinner', label: 'Cena', short: 'Cena' },
];

export const mealLabel = (meal: MealType) => MEALS.find((m) => m.value === meal)?.label ?? meal;

export const isMealType = (v: unknown): v is MealType => MEALS.some((m) => m.value === v);

/**
 * Entrada del diario. Guarda una copia de los nutrientes de esa cantidad:
 * si el alimento cambia en la API, el histórico no se altera.
 */
export interface MealEntry {
  id: string;
  /** Día local `YYYY-MM-DD`. */
  date: string;
  meal: MealType;
  foodId: string;
  foodName: string;
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  createdAt: string;
}

import { create } from 'zustand';

import type { AmountUnit, Food } from '@/domain/foods/types';
import type { Recipe } from '@/domain/recipes/recipes';
import { createId } from '@/lib/id';

export interface DraftIngredient {
  id: string;
  food: Food;
  /** Texto del campo mientras se edita. */
  amount: string;
  unit: AmountUnit;
}

interface DraftValues {
  /** Ausente si la receta es nueva. */
  id?: string;
  name: string;
  servings: string;
  ingredients: DraftIngredient[];
}

interface RecipeDraftState extends DraftValues {
  /** Empieza una receta nueva; si quedó una nueva a medias, la retoma. */
  startNew: () => void;
  edit: (recipe: Recipe, fmt: (n: number) => string) => void;
  patch: (values: Partial<Pick<DraftValues, 'name' | 'servings'>>) => void;
  addIngredient: (food: Food, amount: string, unit: AmountUnit) => void;
  updateIngredient: (id: string, values: Partial<Pick<DraftIngredient, 'amount' | 'unit'>>) => void;
  removeIngredient: (id: string) => void;
  reset: () => void;
}

const EMPTY: DraftValues = { id: undefined, name: '', servings: '1', ingredients: [] };

/** Receta en edición: vive fuera de la pantalla porque los ingredientes se eligen en el buscador. */
export const useRecipeDraft = create<RecipeDraftState>((set) => ({
  ...EMPTY,
  startNew: () => set((s) => (s.id ? EMPTY : s)),
  edit: (recipe, fmt) =>
    set({
      id: recipe.id,
      name: recipe.name,
      servings: fmt(recipe.servings),
      ingredients: recipe.ingredients.map((i) => ({ id: i.id, food: i.food, amount: fmt(i.amount), unit: i.unit })),
    }),
  patch: (values) => set(values),
  addIngredient: (food, amount, unit) =>
    set((s) => ({ ingredients: [...s.ingredients, { id: createId('ri_'), food, amount, unit }] })),
  updateIngredient: (id, values) =>
    set((s) => ({ ingredients: s.ingredients.map((i) => (i.id === id ? { ...i, ...values } : i)) })),
  removeIngredient: (id) => set((s) => ({ ingredients: s.ingredients.filter((i) => i.id !== id) })),
  reset: () => set(EMPTY),
}));

import type { MealType } from '@/domain/diary/types';
import type { DietInfo, StoredFood } from '@/domain/foods/types';
import type { Goal, MacroTargets } from '@/domain/nutrition/types';
import type { Recipe } from '@/domain/recipes/recipes';

export type Exclusion = keyof DietInfo;
export const EXCLUSIONS: readonly Exclusion[] = ['glutenFree', 'lactoseFree', 'vegetarian'];

export type MealsPerDay = 3 | 4 | 5;
export const MEALS_PER_DAY: readonly MealsPerDay[] = [3, 4, 5];

/** Huecos del día. Con 5 comidas hay dos que van a «Merienda y snacks» en el diario. */
export type SlotKey = 'breakfast' | 'morning' | 'lunch' | 'afternoon' | 'dinner';
export const SLOT_MEAL: Record<SlotKey, MealType> = {
  breakfast: 'breakfast',
  morning: 'snack',
  lunch: 'lunch',
  afternoon: 'snack',
  dinner: 'dinner',
};

/** Papel de un alimento dentro de una comida. */
export type FoodRole = 'protein' | 'carb' | 'veg' | 'fruit' | 'fat';
export type ItemRole = FoodRole | 'recipe';

/** De dónde sale un candidato, de más a menos preferente. */
export type Origin = 'own' | 'favorite' | 'used' | 'basic' | 'cached';

export interface FoodCandidate {
  food: StoredFood;
  origin: Origin;
  role: FoodRole;
  /** Comidas en las que encaja. */
  meals: readonly MealType[];
}

export interface RecipeCandidate {
  recipe: Recipe;
  /** El usuario quiere que esté siempre en el plan. */
  pinned: boolean;
  meals: readonly MealType[];
}

export interface DietPrefs {
  /** `null`: el objetivo del perfil. */
  goal: Goal | null;
  mealsPerDay: MealsPerDay;
  exclusions: readonly Exclusion[];
  /** Contador de «Otra propuesta». */
  variant: number;
}

export const DEFAULT_PREFS: DietPrefs = { goal: null, mealsPerDay: 4, exclusions: [], variant: 0 };

export interface PlanFood {
  kind: 'food';
  role: FoodRole;
  food: StoredFood;
  /** En la unidad base del alimento (g o ml). */
  grams: number;
}

export interface PlanRecipe {
  kind: 'recipe';
  role: 'recipe';
  recipe: Recipe;
  portions: number;
}

export type PlanItem = PlanFood | PlanRecipe;

export interface PlanMeal {
  slot: SlotKey;
  /** Fijada: no cambia al recalcular. */
  pinned: boolean;
  items: PlanItem[];
}

export interface DietPlan {
  meals: PlanMeal[];
}

export interface SlotTargets {
  slot: SlotKey;
  targets: MacroTargets;
}

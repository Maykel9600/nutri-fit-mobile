import type { Msg } from '@/domain/message';

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'cut' | 'maintain' | 'bulk';

export interface UserProfile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  /** Gasto diario medido con el peso y el diario, si el usuario lo ha aceptado. Sustituye a la fórmula. */
  measuredTdee?: number;
  goalWeightKg?: number;
}

export interface MacroTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface NutritionPlan {
  bmr: number;
  tdee: number;
  bmi: number;
  targets: MacroTargets;
  split: { proteinPct: number; carbsPct: number; fatPct: number };
  warnings: Msg[];
}

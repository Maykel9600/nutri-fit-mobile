import { msg, type Msg } from '@/domain/message';

import type { ActivityLevel, Goal, MacroTargets, NutritionPlan, Sex, UserProfile } from './types';

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** Ajuste sobre el TDEE según objetivo. */
export const GOAL_KCAL_ADJUSTMENT: Record<Goal, number> = { cut: -0.2, maintain: 0, bulk: 0.1 };

/** g de proteína por kg (rangos habituales en población activa: 1,6–2,2 g/kg). */
export const PROTEIN_G_PER_KG: Record<Goal, number> = { cut: 2.2, maintain: 1.8, bulk: 2.0 };

/** Suelo calórico orientativo para no recomendar dietas muy agresivas sin supervisión. */
export const MIN_KCAL: Record<Sex, number> = { male: 1500, female: 1200 };

const FAT_KCAL_SHARE = 0.25;
const FAT_MIN_G_PER_KG = 0.6;
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

/** Mifflin-St Jeor (1990). */
export function calculateBmr(p: Pick<UserProfile, 'sex' | 'weightKg' | 'heightCm' | 'age'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'male' ? base + 5 : base - 161;
}

export function calculateTdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_FACTORS[activity];
}

/** Gasto según la fórmula, sin tener en cuenta el medido. */
export const formulaTdee = (p: UserProfile) => calculateTdee(calculateBmr(p), p.activityLevel);

export function calculateBmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function calculateTargetKcal(tdee: number, goal: Goal, sex: Sex): { kcal: number; clamped: boolean } {
  const raw = tdee * (1 + GOAL_KCAL_ADJUSTMENT[goal]);
  // Si el propio TDEE está por debajo del suelo, no forzamos un superávit: usamos el TDEE.
  const floor = Math.min(MIN_KCAL[sex], tdee);
  return raw < floor ? { kcal: floor, clamped: true } : { kcal: raw, clamped: false };
}

/**
 * Proteína por kg (según objetivo) → grasa (25 % kcal, mínimo 0,6 g/kg) → carbohidratos = resto.
 * `referenceWeightKg` permite usar un peso de referencia en IMC altos.
 */
export function calculateMacros(
  kcal: number,
  referenceWeightKg: number,
  goal: Goal,
): { targets: MacroTargets; carbsClamped: boolean } {
  const proteinG = referenceWeightKg * PROTEIN_G_PER_KG[goal];
  const fatG = Math.max((kcal * FAT_KCAL_SHARE) / KCAL_PER_G.fat, referenceWeightKg * FAT_MIN_G_PER_KG);
  const remainingKcal = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  const carbsG = Math.max(0, remainingKcal / KCAL_PER_G.carbs);

  return {
    targets: {
      kcal: Math.round(kcal),
      proteinG: Math.round(proteinG),
      carbsG: Math.round(carbsG),
      fatG: Math.round(fatG),
    },
    carbsClamped: remainingKcal < 0,
  };
}

export function macroSplit(t: MacroTargets): NutritionPlan['split'] {
  const p = t.proteinG * KCAL_PER_G.protein;
  const c = t.carbsG * KCAL_PER_G.carbs;
  const f = t.fatG * KCAL_PER_G.fat;
  const total = p + c + f || 1;
  return {
    proteinPct: Math.round((p / total) * 100),
    carbsPct: Math.round((c / total) * 100),
    fatPct: Math.round((f / total) * 100),
  };
}

export function buildNutritionPlan(profile: UserProfile): NutritionPlan {
  const warnings: Msg[] = [];

  const bmr = calculateBmr(profile);
  const tdee = profile.measuredTdee ?? formulaTdee(profile);
  const bmi = calculateBmi(profile.weightKg, profile.heightCm);
  // Con bajo peso no se propone comer por debajo del gasto, aunque se elija «perder grasa».
  const underweight = bmi < 18.5 && profile.goal === 'cut';
  const goal = underweight ? 'maintain' : profile.goal;
  if (underweight) warnings.push(msg('plan.warn.underweight'));
  const { kcal, clamped } = calculateTargetKcal(tdee, goal, profile.sex);
  if (clamped) {
    warnings.push(msg('plan.warn.floor'));
  }

  let referenceWeightKg = profile.weightKg;
  if (bmi >= 30) {
    referenceWeightKg = 25 * (profile.heightCm / 100) ** 2;
    warnings.push(msg('plan.warn.bmi'));
  }

  const { targets, carbsClamped } = calculateMacros(kcal, referenceWeightKg, goal);
  if (carbsClamped) {
    warnings.push(msg('plan.warn.carbs'));
  }
  if (profile.age < 18) {
    warnings.push(msg('plan.warn.minor'));
  }

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    bmi: Math.round(bmi * 10) / 10,
    targets,
    split: macroSplit(targets),
    warnings,
  };
}

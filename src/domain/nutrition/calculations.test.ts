import { describe, expect, it } from '@jest/globals';
import { buildNutritionPlan, calculateBmr, calculateTargetKcal, macroSplit } from './calculations';
import type { UserProfile } from './types';

describe('Mifflin-St Jeor', () => {
  it('hombre 80 kg, 180 cm, 30 años → 1780 kcal', () => {
    expect(calculateBmr({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });

  it('mujer 60 kg, 165 cm, 25 años → 1345,25 kcal', () => {
    expect(calculateBmr({ sex: 'female', weightKg: 60, heightCm: 165, age: 25 })).toBeCloseTo(1345.25);
  });
});

describe('calculateTargetKcal', () => {
  it('aplica −20 % en definición y +10 % en volumen', () => {
    expect(calculateTargetKcal(2500, 'cut', 'male')).toEqual({ kcal: 2000, clamped: false });
    expect(calculateTargetKcal(2500, 'bulk', 'male').kcal).toBeCloseTo(2750);
  });

  it('respeta el suelo calórico', () => {
    expect(calculateTargetKcal(1600, 'cut', 'male')).toEqual({ kcal: 1500, clamped: true });
  });
});

describe('buildNutritionPlan', () => {
  const base: UserProfile = {
    sex: 'male',
    age: 30,
    heightCm: 180,
    weightKg: 80,
    activityLevel: 'moderate',
    goal: 'maintain',
  };

  it('calcula TDEE y macros de mantenimiento', () => {
    const plan = buildNutritionPlan(base);
    expect(plan.bmr).toBe(1780);
    expect(plan.tdee).toBe(2759);
    expect(plan.targets).toEqual({ kcal: 2759, proteinG: 144, carbsG: 373, fatG: 77 });
    expect(plan.warnings).toEqual([]);
  });

  it.each(['cut', 'maintain', 'bulk'] as const)('los macros suman ≈ las kcal objetivo (%s)', (goal) => {
    const { targets: t } = buildNutritionPlan({ ...base, goal });
    expect(Math.abs(t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9 - t.kcal)).toBeLessThan(15);
  });

  it('nunca baja del TDEE cuando este es inferior al suelo calórico', () => {
    const plan = buildNutritionPlan({
      sex: 'female',
      age: 60,
      heightCm: 150,
      weightKg: 45,
      activityLevel: 'sedentary',
      goal: 'cut',
    });
    expect(plan.targets.kcal).toBe(1112);
    expect(plan.warnings.length).toBeGreaterThan(0);
  });

  it('usa peso de referencia con IMC ≥ 30', () => {
    const plan = buildNutritionPlan({ ...base, weightKg: 130 });
    // Peso de referencia = 25 × 1,8² = 81 kg → 1,8 g/kg ≈ 146 g (no 234 g)
    expect(plan.targets.proteinG).toBe(146);
    expect(plan.warnings.some((w) => w.key === 'plan.warn.bmi')).toBe(true);
  });

  it('avisa en menores de edad', () => {
    expect(buildNutritionPlan({ ...base, age: 16 }).warnings.some((w) => w.key === 'plan.warn.minor')).toBe(true);
  });
});

describe('macroSplit', () => {
  it('reparte porcentajes que suman ~100', () => {
    const s = macroSplit({ kcal: 2000, proteinG: 150, carbsG: 200, fatG: 67 });
    expect(s.proteinPct + s.carbsPct + s.fatPct).toBeGreaterThanOrEqual(99);
    expect(s.proteinPct + s.carbsPct + s.fatPct).toBeLessThanOrEqual(101);
  });
});

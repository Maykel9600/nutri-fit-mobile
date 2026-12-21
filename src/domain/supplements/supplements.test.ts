import { describe, expect, it } from '@jest/globals';
import { buildNutritionPlan } from '../nutrition/calculations';
import type { UserProfile } from '../nutrition/types';
import { getSupplementGuide, SUPPLEMENT_DISCLAIMER } from './supplements';

const adult: UserProfile = {
  sex: 'male',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderate',
  goal: 'maintain',
};

const guideFor = (p: UserProfile) => getSupplementGuide(p, buildNutritionPlan(p));

describe('getSupplementGuide', () => {
  it('incluye siempre el aviso informativo', () => {
    expect(guideFor(adult).disclaimer).toBe(SUPPLEMENT_DISCLAIMER);
  });

  it('adulto: proteína, creatina, cafeína e hidratación', () => {
    const guide = guideFor(adult);
    expect(guide.items.map((i) => i.id)).toEqual(['protein', 'creatine', 'caffeine', 'hydration']);
    expect(guide.items[0].dose).toBe('144 g/día en total');
    expect(guide.items.find((i) => i.id === 'hydration')?.dose).toContain('2,8 L');
  });

  it('menor de edad: solo hidratación y aviso', () => {
    const guide = guideFor({ ...adult, age: 16 });
    expect(guide.items.map((i) => i.id)).toEqual(['hydration']);
    expect(guide.notice).toBeDefined();
  });

  it('la cafeína nunca supera 400 mg', () => {
    const caffeine = guideFor({ ...adult, weightKg: 150 }).items.find((i) => i.id === 'caffeine');
    const numbers = (caffeine?.dose.match(/\d+/g) ?? []).map(Number);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(400);
  });
});

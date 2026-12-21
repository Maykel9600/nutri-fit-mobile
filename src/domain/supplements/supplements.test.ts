import { describe, expect, it } from '@jest/globals';
import { getI18n } from '@/i18n/i18n';
import { buildNutritionPlan } from '../nutrition/calculations';
import type { UserProfile } from '../nutrition/types';
import { getSupplementGuide } from './supplements';

const { m } = getI18n('es');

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
    for (const locale of ['es', 'en'] as const) {
      const text = getI18n(locale).m(guideFor(adult).disclaimer);
      expect(text).toMatch(locale === 'es' ? /no es consejo médico/ : /not medical advice/);
    }
  });

  it('adulto: proteína, creatina, cafeína e hidratación', () => {
    const guide = guideFor(adult);
    expect(guide.items.map((i) => i.id)).toEqual(['protein', 'creatine', 'caffeine', 'hydration']);
    expect(m(guide.items[0].dose)).toBe('144 g/día en total');
    expect(m(guide.items[3].dose)).toContain('2,8 L');
  });

  it('menor de edad: solo hidratación y aviso', () => {
    const guide = guideFor({ ...adult, age: 16 });
    expect(guide.items.map((i) => i.id)).toEqual(['hydration']);
    expect(guide.notice).toBeDefined();
  });

  it('la cafeína nunca supera 400 mg', () => {
    const caffeine = guideFor({ ...adult, weightKg: 150 }).items.find((i) => i.id === 'caffeine');
    const numbers = (m(caffeine!.dose).match(/\d+/g) ?? []).map(Number);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(400);
  });
});

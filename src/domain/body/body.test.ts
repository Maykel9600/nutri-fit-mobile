import { describe, expect, it } from '@jest/globals';

import { addDays } from '@/domain/diary/dates';
import { buildNutritionPlan, formulaTdee } from '@/domain/nutrition/calculations';
import type { UserProfile } from '@/domain/nutrition/types';

import {
  bodyWarnings,
  checkIn,
  estimateExpenditure,
  parseGoalWeight,
  type Point,
  slopePerDay,
  trend,
  validateBodyForm,
  weeklyRate,
  weeksToGoal,
} from './body';

const PROFILE: UserProfile = { sex: 'male', age: 30, heightCm: 178, weightKg: 80, activityLevel: 'moderate', goal: 'cut' };
const TODAY = '2026-12-23';
const EMPTY = { weightKg: '', waistCm: '', hipCm: '', chestCm: '', armCm: '', thighCm: '' };

/** Persona simulada: gasta `tdee`, come `kcal` y la báscula oscila `noise` kg de forma determinista. */
function simulate({ tdee, kcal, days = 28, every = 1, noise = 0.4 }: { tdee: number; kcal: number; days?: number; every?: number; noise?: number }) {
  const start = addDays(TODAY, -days);
  const weights: Point[] = [];
  const intake: { date: string; kcal: number }[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(start, i);
    if (i % every === 0) weights.push({ date, value: 80 + (i * (kcal - tdee)) / 7700 + noise * Math.sin(i * 2.4) });
    if (i < days) intake.push({ date, kcal: kcal + (i % 2 ? 150 : -150) });
  }
  return { weights, intake };
}
const estimate = (input: ReturnType<typeof simulate>, profile = PROFILE) =>
  estimateExpenditure({ profile, ...input, today: TODAY });

describe('tendencia', () => {
  it('suaviza un día raro y converge a un peso estable', () => {
    const flat = Array.from({ length: 10 }, (_, i) => ({ date: addDays('2026-12-01', i), value: i === 5 ? 83 : 80 }));
    const line = trend(flat);
    expect(line[5].value).toBeCloseTo(80.3);
    expect(line[9].value).toBeLessThan(80.25);
  });
  it('tras una pausa larga, el dato nuevo pesa más', () => {
    const after = (gap: number) => trend([{ date: '2026-11-01', value: 80 }, { date: addDays('2026-11-01', gap), value: 76 }])[1].value;
    expect(after(1)).toBeCloseTo(79.6);
    expect(after(30)).toBeLessThan(76.3);
  });
  it('la pendiente sale en kg por semana y exige datos suficientes', () => {
    const points = Array.from({ length: 15 }, (_, i) => ({ date: addDays(TODAY, i - 14), value: 80 - i * 0.1 }));
    expect(slopePerDay(points)!.slope).toBeCloseTo(-0.1);
    expect(weeklyRate(points, TODAY)).toBeCloseTo(-0.7);
    expect(weeklyRate(points.slice(-5), TODAY)).toBeUndefined();
    expect(weeklyRate([], TODAY)).toBeUndefined();
  });
});

describe('gasto medido', () => {
  it.each([2300, 2700, 3000])('recupera un gasto real de %i kcal aunque la báscula oscile', (tdee) => {
    const e = estimate(simulate({ tdee, kcal: 2200 }));
    expect(e.kind).toBe('ready');
    if (e.kind !== 'ready') return;
    expect(Math.abs(e.kcal - tdee)).toBeLessThanOrEqual(Math.max(60, e.margin));
    expect(e.margin).toBeLessThanOrEqual(400);
  });
  it('también con superávit y pesándose cada tres días', () => {
    const e = estimate(simulate({ tdee: 2600, kcal: 3000, every: 3, noise: 0.2 }));
    expect(e.kind === 'ready' && Math.abs(e.kcal - 2600)).toBeLessThanOrEqual(150);
  });
  it('sin datos bastantes dice qué falta', () => {
    expect(estimate(simulate({ tdee: 2600, kcal: 2200, days: 10 }))).toEqual({ kind: 'collecting', weighIns: 11, days: 10, loggedDays: 10, neededLogged: 12 });
    expect(estimate({ weights: [], intake: [] }).kind).toBe('collecting');
  });
  it('los días a medio registrar no cuentan como dieta', () => {
    const data = simulate({ tdee: 2600, kcal: 2200 });
    const e = estimate({ ...data, intake: data.intake.map((d, i) => (i % 2 ? { ...d, kcal: 300 } : d)) });
    expect(e.kind).toBe('collecting');
  });
  it('si los números no cuadran, no los usa', () => {
    expect(estimate(simulate({ tdee: 2600, kcal: 2200, noise: 4 })).kind).toBe('noisy');
    // Come 2.600 pero solo apunta 1.300 y no adelgaza: faltan comidas.
    const under = simulate({ tdee: 2600, kcal: 2600 });
    expect(estimate({ ...under, intake: under.intake.map((d) => ({ ...d, kcal: 1300 })) }).kind).toBe('implausible');
  });
});

describe('revisión del objetivo', () => {
  const ready = (kcal: number) => ({ kind: 'ready', kcal, margin: 100, days: 28 }) as const;
  it('propone el objetivo con el gasto medido y no toca el perfil original', () => {
    const c = checkIn(PROFILE, 79.2, ready(2400))!;
    expect(c.profile).toMatchObject({ weightKg: 79.2, measuredTdee: 2400 });
    expect(c.after.kcal).toBe(1920);
    expect(c.before).toEqual(buildNutritionPlan(PROFILE).targets);
    expect(PROFILE.measuredTdee).toBeUndefined();
  });
  it('no molesta por cambios pequeños, y se calla tras aplicarlos', () => {
    const { profile } = checkIn(PROFILE, 79.2, ready(2400))!;
    expect(checkIn(profile, 79.4, ready(2430))).toBeUndefined();
    expect(checkIn(PROFILE, 80.3, { kind: 'noisy' })).toBeUndefined();
  });
  it('nunca baja del suelo de kcal ni se ofrece a menores', () => {
    expect(checkIn(PROFILE, 80, ready(1700))!.after.kcal).toBe(1500);
    expect(checkIn({ ...PROFILE, age: 16 }, 70, ready(2000))).toBeUndefined();
  });
  it('con bajo peso no aplica déficit', () => {
    const plan = buildNutritionPlan({ ...PROFILE, weightKg: 55 });
    expect(plan.targets.kcal).toBe(plan.tdee);
    expect(plan.warnings.map((w) => w.key)).toContain('plan.warn.underweight');
  });
  it('sin gasto medido, el plan sigue siendo el de la fórmula', () => {
    expect(buildNutritionPlan(PROFILE).tdee).toBe(Math.round(formulaTdee(PROFILE)));
  });
});

describe('objetivo y avisos', () => {
  it('rechaza un peso objetivo por debajo del rango saludable', () => {
    expect(parseGoalWeight('72,5', 178)).toEqual({ ok: true, value: 72.5 });
    expect(parseGoalWeight('', 178)).toEqual({ ok: true, value: undefined });
    expect(parseGoalWeight('50', 178)).toEqual({ ok: false, error: { key: 'progress.error.underweight', params: { kg: 58.7 } } });
    expect(parseGoalWeight('58,7', 178).ok).toBe(true);
    expect(parseGoalWeight('abc', 178).ok).toBe(false);
  });
  it('calcula las semanas solo si se avanza hacia el objetivo', () => {
    expect(weeksToGoal(80, 75, -0.5)).toBe(10);
    expect(weeksToGoal(80, 75, 0.5)).toBeUndefined();
    expect(weeksToGoal(80, 75, undefined)).toBeUndefined();
    expect(weeksToGoal(75.1, 75, -0.5)).toBe(0);
    expect(weeksToGoal(80, 60, -0.06)).toBeUndefined();
  });
  it('avisa de una pérdida rápida, del bajo peso y a los menores', () => {
    const keys = (...a: Parameters<typeof bodyWarnings>) => bodyWarnings(...a).map((w) => w.key);
    expect(keys(PROFILE, 80, -0.9)).toEqual(['progress.warn.fast']);
    expect(keys(PROFILE, 80, -0.5)).toEqual([]);
    expect(keys(PROFILE, 55, 0)).toEqual(['progress.warn.underweight']);
    expect(keys({ ...PROFILE, age: 15 }, undefined, undefined)).toEqual(['progress.warn.minor']);
  });
  it('valida peso y medidas', () => {
    expect(validateBodyForm({ ...EMPTY, weightKg: '79,46', waistCm: '84' })).toEqual({ ok: true, values: { weightKg: 79.5, waistCm: 84 } });
    expect(validateBodyForm(EMPTY).ok).toBe(false);
    expect(validateBodyForm({ ...EMPTY, weightKg: '8' }).ok).toBe(false);
    expect(validateBodyForm({ ...EMPTY, armCm: 'x' }).ok).toBe(false);
  });
});

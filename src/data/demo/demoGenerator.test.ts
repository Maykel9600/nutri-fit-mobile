import { describe, expect, it } from '@jest/globals';

import { sumNutrients } from '@/domain/diary/diary';

import { DEMO_DAYS, generateDemoData } from './demoGenerator';

const TODAY = '2026-12-21';

describe('generateDemoData', () => {
  it('es determinista con la misma semilla', () => {
    expect(generateDemoData({ today: TODAY })).toEqual(generateDemoData({ today: TODAY }));
  });

  it('cubre los días anteriores a hoy, nunca hoy', () => {
    const data = generateDemoData({ today: TODAY });
    const dates = new Set(data.habitLogs.map((l) => l.date));
    expect(dates.size).toBe(DEMO_DAYS);
    expect(dates.has(TODAY)).toBe(false);
    expect([...dates].sort()[0]).toBe('2026-12-08');
  });

  it('todos los ids llevan prefijo demo y no se repiten', () => {
    const data = generateDemoData({ today: TODAY });
    const ids = [...data.meals.map((m) => m.id), ...data.sessions.flatMap((s) => [s.id, ...s.sets.map((x) => x.id)])];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('demo-'))).toBe(true);
    expect(data.foods.every((f) => f.id.startsWith('custom:demo-'))).toBe(true);
  });

  it('las calorías diarias rondan el objetivo', () => {
    const data = generateDemoData({ today: TODAY, targetKcal: 2767 });
    const byDate = new Map<string, typeof data.meals>();
    for (const m of data.meals) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
    for (const meals of byDate.values()) {
      const kcal = sumNutrients(meals).kcal;
      expect(kcal).toBeGreaterThan(2767 * 0.7);
      expect(kcal).toBeLessThan(2767 * 1.3);
    }
  });

  it('4 entrenos por semana con sobrecarga progresiva y hábito marcado', () => {
    const data = generateDemoData({ today: TODAY });
    expect(data.sessions.length).toBeGreaterThanOrEqual(7);
    const bench = data.sessions
      .flatMap((s) => s.sets.filter((x) => x.exerciseId === 'ex-bench').map((x) => ({ date: s.date, kg: x.weightKg })))
      .sort((a, b) => a.date.localeCompare(b.date));
    expect(bench.at(-1)!.kg).toBeGreaterThan(bench[0].kg);
    for (const s of data.sessions) {
      expect(data.habitLogs).toContainEqual({ date: s.date, habitId: 'workout', value: 1 });
    }
  });

  it('respeta los días con datos reales', () => {
    const skip = new Set(['2026-12-14', '2026-12-15']);
    const data = generateDemoData({ today: TODAY, skipMealDates: skip, skipWorkoutDates: skip });
    expect(data.meals.some((m) => skip.has(m.date))).toBe(false);
    expect(data.sessions.some((s) => skip.has(s.date))).toBe(false);
  });
});

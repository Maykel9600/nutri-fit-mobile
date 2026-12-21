import { describe, expect, it } from '@jest/globals';

import { addDays, formatDayLabel, fromDateKey, isDateKey, toDateKey } from './dates';
import {
  buildMealEntry,
  dayProgress,
  groupByMeal,
  parseGrams,
  progress,
  quickPortions,
  suggestMeal,
  sumNutrients,
} from './diary';
import type { MealEntry } from './types';

const food = {
  id: 'off:1',
  name: 'Yogur griego',
  brand: 'Danone',
  per100g: { kcal: 98, proteinG: 4.6, carbsG: 6.5, fatG: 6 },
};

const entry = (id: string, meal: MealEntry['meal'], createdAt: string, grams = 100): MealEntry =>
  buildMealEntry({ id, food, grams, meal, date: '2026-12-21', createdAt });

describe('fechas', () => {
  it('usa el día local y suma días cruzando meses y años', () => {
    expect(toDateKey(new Date(2026, 11, 21, 0, 30))).toBe('2026-12-21');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(toDateKey(fromDateKey('2026-03-29'))).toBe('2026-03-29'); // cambio de hora en España
  });

  it('valida claves de fecha', () => {
    expect(isDateKey('2026-12-21')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('21/12/2026')).toBe(false);
    expect(isDateKey(undefined)).toBe(false);
  });

  it('etiqueta los días en español', () => {
    const today = '2026-12-21';
    expect(formatDayLabel(today, today)).toBe('Hoy');
    expect(formatDayLabel('2026-12-20', today)).toBe('Ayer');
    expect(formatDayLabel('2026-12-22', today)).toBe('Mañana');
    expect(formatDayLabel('2026-12-17', today)).toBe('jueves, 17 dic');
    expect(formatDayLabel('2025-12-17', today)).toBe('miércoles, 17 dic 2025');
  });
});

describe('entradas y totales', () => {
  it('guarda una copia de los nutrientes de la cantidad', () => {
    const e = entry('a', 'breakfast', '2026-12-21T08:00:00Z', 150);
    expect(e).toMatchObject({ foodName: 'Yogur griego (Danone)', grams: 150, kcal: 147, proteinG: 6.9, carbsG: 9.8, fatG: 9 });
  });

  it('suma sin errores de coma flotante', () => {
    const t = sumNutrients([
      { kcal: 10, proteinG: 0.1, carbsG: 0.2, fatG: 0.7 },
      { kcal: 20, proteinG: 0.2, carbsG: 0.1, fatG: 0.6 },
    ]);
    expect(t).toEqual({ kcal: 30, proteinG: 0.3, carbsG: 0.3, fatG: 1.3 });
  });

  it('agrupa por comida en orden y mantiene las comidas vacías', () => {
    const groups = groupByMeal([
      entry('b', 'dinner', '2026-12-21T21:00:00Z'),
      entry('a2', 'breakfast', '2026-12-21T09:00:00Z'),
      entry('a1', 'breakfast', '2026-12-21T08:00:00Z'),
    ]);
    expect(groups.map((g) => g.meal)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
    expect(groups[0].entries.map((e) => e.id)).toEqual(['a1', 'a2']);
    expect(groups[0].totals.kcal).toBe(196);
    expect(groups[1].entries).toHaveLength(0);
  });

  it('calcula lo que queda y marca si se supera el objetivo', () => {
    expect(progress(1500, 2000)).toEqual({ consumed: 1500, target: 2000, remaining: 500, ratio: 0.75, over: false });
    expect(progress(2300, 2000)).toMatchObject({ remaining: -300, ratio: 1, over: true });
    expect(progress(10, 0)).toMatchObject({ ratio: 0, over: false });
    const p = dayProgress({ kcal: 1000, proteinG: 72, carbsG: 0, fatG: 80 }, { kcal: 2000, proteinG: 144, carbsG: 250, fatG: 70 });
    expect(p.protein.ratio).toBe(0.5);
    expect(p.fat.over).toBe(true);
  });
});

describe('entrada de cantidad', () => {
  it('acepta coma decimal y redondea a 1 decimal', () => {
    expect(parseGrams(' 12,55 ')).toEqual({ ok: true, grams: 12.6 });
    expect(parseGrams('150')).toEqual({ ok: true, grams: 150 });
  });

  it('rechaza vacíos, texto y valores fuera de rango', () => {
    expect(parseGrams('')).toMatchObject({ ok: false });
    expect(parseGrams('abc')).toMatchObject({ ok: false });
    expect(parseGrams('-5')).toMatchObject({ ok: false });
    expect(parseGrams('0')).toMatchObject({ ok: false, error: 'Mínimo 1 g.' });
    expect(parseGrams('2500')).toMatchObject({ ok: false, error: 'Máximo 2000 g por entrada.' });
  });

  it('propone la ración de la fuente primero sin duplicar', () => {
    expect(quickPortions(150).map((p) => p.grams)).toEqual([150, 50, 100, 200]);
    expect(quickPortions(30)[0].label).toBe('1 ración · 30 g');
    expect(quickPortions(undefined).map((p) => p.grams)).toEqual([50, 100, 150, 200]);
  });

  it('sugiere la comida según la hora', () => {
    expect([8, 14, 18, 22].map(suggestMeal)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
  });
});

import { describe, expect, it } from '@jest/globals';

import { getI18n } from '@/i18n/i18n';

import { addDays, fromDateKey, isDateKey, toDateKey } from './dates';
import {
  buildMealEntry,
  dayProgress,
  duplicateEntries,
  editMealEntry,
  groupByMeal,
  parseAmount,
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

const { m } = getI18n('es');
const parseGrams = (text: string) => parseAmount(text, {}, 'g');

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

describe('editar y duplicar', () => {
  it('mover de comida sin cambiar la cantidad conserva los nutrientes registrados', () => {
    const old = entry('a', 'breakfast', '2026-12-21T08:00:00Z', 150);
    const corrected = { ...food, name: 'Yogur', per100g: { ...food.per100g, kcal: 50 } };
    const next = (grams: number) =>
      buildMealEntry({ id: 'a', food: corrected, grams, meal: 'dinner', date: old.date, createdAt: old.createdAt });
    expect(editMealEntry(old, next(150))).toMatchObject({ meal: 'dinner', kcal: 147, foodName: 'Yogur griego (Danone)' });
    expect(editMealEntry(old, next(100))).toMatchObject({ kcal: 50, foodName: 'Yogur (Danone)' });
  });

  it('duplica como registros nuevos, en orden y sin tocar los originales', () => {
    const source = [entry('b', 'lunch', '2026-12-20T14:00:00Z'), entry('a', 'breakfast', '2026-12-20T08:00:00Z')];
    const before = structuredClone(source);
    let n = 0;
    const copies = duplicateEntries(source, { date: '2026-12-22', now: new Date('2026-12-22T09:00:00Z'), newId: () => `n${++n}` });
    expect(copies.map((c) => [c.id, c.meal, c.date])).toEqual([
      ['n1', 'breakfast', '2026-12-22'],
      ['n2', 'lunch', '2026-12-22'],
    ]);
    expect(copies[0].createdAt < copies[1].createdAt).toBe(true);
    expect(copies[0].kcal).toBe(source[1].kcal);
    expect(source).toEqual(before);
  });
});

describe('entrada de cantidad', () => {
  it('acepta coma decimal y redondea a 1 decimal', () => {
    expect(parseGrams(' 12,55 ')).toEqual({ ok: true, amount: 12.6, grams: 12.6 });
    expect(parseGrams('150')).toEqual({ ok: true, amount: 150, grams: 150 });
  });

  it('rechaza vacíos, texto y valores fuera de rango', () => {
    expect(parseGrams('')).toMatchObject({ ok: false });
    expect(parseGrams('abc')).toMatchObject({ ok: false });
    expect(parseGrams('-5')).toMatchObject({ ok: false });
    const errorOf = (text: string) => {
      const r = parseGrams(text);
      return r.ok ? undefined : m(r.error);
    };
    expect(errorOf('0')).toBe('Mínimo 1 g.');
    expect(errorOf('2500')).toBe('Máximo 2.000 g por entrada.');
  });

  it('convierte la porción a gramos y aplica los límites sobre el resultado', () => {
    const whey = { servingG: 30, servingUnit: 'scoop' as const };
    expect(parseAmount('1,5', whey, 'scoop')).toEqual({ ok: true, amount: 1.5, grams: 45 });
    expect(parseAmount('100', whey, 'scoop').ok).toBe(false);
  });

  it('propone la ración de la fuente primero sin duplicar', () => {
    expect(quickPortions({ servingG: 150 }).map((p) => p.grams)).toEqual([150, 50, 100, 200]);
    expect(quickPortions({ servingG: 30, servingUnit: 'scoop' })[0]).toEqual({ amount: 1, unit: 'scoop', grams: 30 });
    expect(quickPortions({}).map((p) => p.grams)).toEqual([50, 100, 150, 200]);
  });

  it('sugiere la comida según la hora', () => {
    expect([8, 14, 18, 22].map(suggestMeal)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
  });
});

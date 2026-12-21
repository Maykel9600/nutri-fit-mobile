import { describe, expect, it } from '@jest/globals';

import type { UserProfile } from '@/domain/nutrition/types';

import {
  bestStreak,
  clampQuantity,
  currentStreak,
  dayStatus,
  type Habit,
  habitStreak,
  isHabitDone,
  lastDays,
  personalizeHabits,
  toValuesByDate,
  type ValuesByDate,
} from './habits';

const HABITS: Habit[] = [
  { id: 'water', label: 'Agua', kind: 'quantity', unit: 'ml', dailyTarget: 2500, sortOrder: 1 },
  { id: 'steps', label: 'Pasos', kind: 'quantity', unit: 'pasos', dailyTarget: 8000, sortOrder: 2 },
  { id: 'sleep', label: 'Sueño', kind: 'quantity', unit: 'h', dailyTarget: 7, sortOrder: 3 },
  { id: 'creatine', label: 'Creatina', kind: 'boolean', sortOrder: 4 },
  { id: 'workout', label: 'Entreno', kind: 'boolean', sortOrder: 5 },
];

const PERFECT = { water: 2500, steps: 9000, sleep: 8, creatine: 1, workout: 1 };
const FOUR_OF_FIVE = { water: 2500, steps: 9000, sleep: 8, creatine: 1 };
const THREE_OF_FIVE = { water: 2500, steps: 9000, sleep: 8 };

const TODAY = '2026-12-21';

describe('cumplimiento', () => {
  it('distingue hábitos de sí/no y de cantidad', () => {
    expect(isHabitDone(HABITS[3], 1)).toBe(true);
    expect(isHabitDone(HABITS[3], 0)).toBe(false);
    expect(isHabitDone(HABITS[0], 2499)).toBe(false);
    expect(isHabitDone(HABITS[0], 2500)).toBe(true);
    expect(isHabitDone(HABITS[2], undefined)).toBe(false);
  });

  it('un día cuenta con el 80 % de los hábitos (4 de 5)', () => {
    expect(dayStatus(HABITS, FOUR_OF_FIVE)).toEqual({ done: 4, total: 5, required: 4, completed: true });
    expect(dayStatus(HABITS, THREE_OF_FIVE).completed).toBe(false);
    expect(dayStatus(HABITS, undefined).done).toBe(0);
    expect(dayStatus([], {}).completed).toBe(false);
  });

  it('personaliza el agua con el peso (35 ml/kg, redondeo a 100 ml)', () => {
    const profile = { weightKg: 80.5 } as UserProfile;
    expect(personalizeHabits(HABITS, profile)[0].dailyTarget).toBe(2800);
    expect(personalizeHabits(HABITS, null)[0].dailyTarget).toBe(2500);
  });

  it('recorta cantidades fuera de rango', () => {
    expect(clampQuantity('water', -250)).toBe(0);
    expect(clampQuantity('water', 25000)).toBe(10000);
    expect(clampQuantity('sleep', 7.26)).toBe(7.3);
    expect(clampQuantity('steps', Number.NaN)).toBe(0);
  });
});

describe('rachas', () => {
  const days = (entries: [string, Record<string, number>][]): ValuesByDate => Object.fromEntries(entries);

  it('cuenta días seguidos hasta hoy', () => {
    const data = days([
      ['2026-12-19', PERFECT],
      ['2026-12-20', FOUR_OF_FIVE],
      ['2026-12-21', PERFECT],
    ]);
    expect(currentStreak(HABITS, data, TODAY)).toBe(3);
  });

  it('hoy sin completar no rompe la racha de ayer', () => {
    const data = days([
      ['2026-12-19', PERFECT],
      ['2026-12-20', PERFECT],
      ['2026-12-21', THREE_OF_FIVE],
    ]);
    expect(currentStreak(HABITS, data, TODAY)).toBe(2);
  });

  it('un día fallido corta la racha', () => {
    const data = days([
      ['2026-12-18', PERFECT],
      ['2026-12-19', THREE_OF_FIVE],
      ['2026-12-20', PERFECT],
    ]);
    expect(currentStreak(HABITS, data, TODAY)).toBe(1);
    expect(currentStreak(HABITS, {}, TODAY)).toBe(0);
  });

  it('calcula la mejor racha y la de cada hábito, cruzando meses', () => {
    const data = days([
      ['2026-11-28', PERFECT],
      ['2026-11-29', PERFECT],
      ['2026-11-30', PERFECT],
      ['2026-12-01', PERFECT],
      ['2026-12-20', { creatine: 1 }],
      ['2026-12-21', { creatine: 1 }],
    ]);
    expect(bestStreak(HABITS, data, TODAY)).toBe(4);
    expect(habitStreak(HABITS[3], data, TODAY)).toBe(2);
    expect(habitStreak(HABITS[4], data, TODAY)).toBe(0);
  });
});

describe('utilidades', () => {
  it('genera los últimos días en orden y agrupa registros', () => {
    expect(lastDays('2027-01-02', 4)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(
      toValuesByDate([
        { date: TODAY, habitId: 'water', value: 500 },
        { date: TODAY, habitId: 'creatine', value: 1 },
      ]),
    ).toEqual({ [TODAY]: { water: 500, creatine: 1 } });
  });
});

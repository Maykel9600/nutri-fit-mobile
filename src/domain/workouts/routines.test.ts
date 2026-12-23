import { describe, expect, it } from '@jest/globals';

import { MIGRATIONS } from '@/data/db/migrations';

import { exerciseHistory, formatClock, stepTarget, suggestProgression, TEMPLATE_EXERCISES, validateRoutine } from './routines';

const target = { sets: 3, repsMin: 8, repsMax: 12 };
const sets = (weightKg: number, ...reps: number[]) => reps.map((r) => ({ reps: r, weightKg }));
const next = (last: ReturnType<typeof sets>, group: 'chest' | 'legs' | 'cardio' = 'chest') => {
  const p = suggestProgression(target, last, group);
  return p && [p.weightKg, p.reps, p.reason.key.replace('routine.why.', '')];
};

describe('doble progresión', () => {
  it('sube repeticiones dentro del rango', () => expect(next(sets(60, 9, 9, 8))).toEqual([60, 10, 'reps']));
  it('sube peso al completar todas las series arriba', () => {
    expect(next(sets(60, 12, 12, 12))).toEqual([62.5, 8, 'weight']);
    expect(next(sets(100, 12, 12, 13), 'legs')).toEqual([105, 8, 'weight']);
    expect(next(sets(8, 12, 12, 12))).toEqual([9, 8, 'weight']);
  });
  it('no sube peso si faltó una serie o no todas llegaron', () => {
    expect(next(sets(60, 12, 12))).toEqual([60, 12, 'allSets']);
    expect(next(sets(60, 12, 11, 10))).toEqual([60, 12, 'allSets']);
  });
  it('mantiene la carga si no se llega al mínimo', () => expect(next(sets(60, 6, 5, 5))).toEqual([60, 8, 'hold']));
  it('solo mira las series con el peso más alto', () => expect(next([...sets(40, 12), ...sets(60, 9, 8)])).toEqual([60, 10, 'reps']));
  it('sin peso, una repetición más', () => expect(next(sets(0, 12, 12, 12))).toEqual([0, 13, 'reps']));
  it('no opina sin historial ni en cardio', () => {
    expect(next([])).toBeUndefined();
    expect(next(sets(0, 20), 'cardio')).toBeUndefined();
  });
});

describe('edición de rutinas', () => {
  const e = { exerciseId: 'ex-bench', ...target };
  it('el rango nunca se cruza y respeta los límites', () => {
    expect(stepTarget({ ...e, repsMin: 12 }, 'repsMin', 1)).toMatchObject({ repsMin: 13, repsMax: 13 });
    expect(stepTarget({ ...e, repsMax: 8 }, 'repsMax', -1)).toMatchObject({ repsMin: 7, repsMax: 7 });
    expect(stepTarget({ ...e, sets: 1 }, 'sets', -1).sets).toBe(1);
  });
  it('exige nombre y ejercicios', () => {
    expect(validateRoutine({ name: ' ', exercises: [] })).toMatchObject({ name: { key: 'error.required' }, exercises: { key: 'routine.error.empty' } });
    expect(validateRoutine({ name: 'A', exercises: [e] })).toEqual({});
  });
  it('las plantillas usan ejercicios del catálogo, sin repetir', () => {
    for (const exercises of Object.values(TEMPLATE_EXERCISES)) {
      expect(new Set(exercises.map((x) => x.exerciseId)).size).toBe(exercises.length);
      for (const x of exercises) {
        expect(MIGRATIONS.join()).toContain(`'${x.exerciseId}'`);
        expect(x.repsMin).toBeLessThanOrEqual(x.repsMax);
      }
    }
  });
});

it('agrupa el historial por sesión', () => {
  const h = exerciseHistory([
    { sessionId: 'b', date: '2026-12-10', reps: 8, weightKg: 62.5 },
    { sessionId: 'a', date: '2026-12-03', reps: 8, weightKg: 60 },
    { sessionId: 'a', date: '2026-12-03', reps: 10, weightKg: 55 },
  ]);
  expect(h.map((p) => [p.sessionId, p.best1RM, p.maxWeightKg, p.maxReps, p.volumeKg])).toEqual([
    ['a', 76, 60, 10, 1030],
    ['b', 79.2, 62.5, 8, 500],
  ]);
});

it('formatea la cuenta atrás', () => expect([0, 9, 62, 180].map(formatClock)).toEqual(['0:00', '0:09', '1:02', '3:00']));

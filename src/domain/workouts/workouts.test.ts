import { describe, expect, it } from '@jest/globals';

import {
  durationMinutes,
  estimate1RM,
  formatSet,
  formatSetsCompact,
  groupByExercise,
  parseReps,
  parseWeight,
  personalRecordSetIds,
  recordsByExercise,
  sessionTitleFromGroups,
  suggestNextSet,
  summarizeSession,
  validateExerciseName,
  type WorkoutSet,
} from './workouts';

let n = 0;
const set = (exerciseId: string, reps: number, weightKg: number, setIndex = 1): WorkoutSet => ({
  id: `s${++n}`,
  sessionId: 'a',
  exerciseId,
  setIndex,
  reps,
  weightKg,
});

describe('validación', () => {
  it('repeticiones enteras entre 1 y 100', () => {
    expect(parseReps('8')).toEqual({ ok: true, value: 8 });
    expect(parseReps('')).toMatchObject({ ok: false });
    expect(parseReps('7,5')).toMatchObject({ ok: false });
    expect(parseReps('0')).toMatchObject({ ok: false });
    expect(parseReps('101')).toMatchObject({ ok: false });
  });

  it('peso con coma decimal, vacío = peso corporal, redondeo a 0,25 kg', () => {
    expect(parseWeight('62,5')).toEqual({ ok: true, value: 62.5 });
    expect(parseWeight('')).toEqual({ ok: true, value: 0 });
    expect(parseWeight('20.1')).toEqual({ ok: true, value: 20 });
    expect(parseWeight('-5')).toMatchObject({ ok: false });
    expect(parseWeight('abc')).toMatchObject({ ok: false });
    expect(parseWeight('501')).toMatchObject({ ok: false });
  });

  it('nombre de ejercicio sin duplicados (ignora mayúsculas y espacios)', () => {
    const existing = [{ name: 'Press banca' }];
    expect(validateExerciseName('  press   BANCA ', existing)).toBeDefined();
    expect(validateExerciseName('ab', existing)).toBeDefined();
    expect(validateExerciseName('Press militar', existing)).toBeUndefined();
  });
});

describe('métricas', () => {
  it('1RM de Epley: 100 kg × 10 ≈ 133,3 kg; 1 rep = el peso; sin peso = 0', () => {
    expect(estimate1RM({ reps: 10, weightKg: 100 })).toBe(133.3);
    expect(estimate1RM({ reps: 1, weightKg: 140 })).toBe(140);
    expect(estimate1RM({ reps: 15, weightKg: 0 })).toBe(0);
  });

  it('agrupa por ejercicio en orden de inicio y ordena las series', () => {
    const sets = [set('squat', 5, 100, 2), set('bench', 8, 60, 1), set('squat', 5, 100, 1)];
    const blocks = groupByExercise(sets);
    expect(blocks.map((b) => b.exerciseId)).toEqual(['squat', 'bench']);
    expect(blocks[0].sets.map((s) => s.setIndex)).toEqual([1, 2]);
  });

  it('resumen: ejercicios, series, reps, volumen y duración', () => {
    const sets = [set('squat', 5, 100), set('squat', 5, 100), set('pullup', 10, 0)];
    const summary = summarizeSession(sets, {
      startedAt: '2026-12-21T18:00:00.000Z',
      finishedAt: '2026-12-21T19:05:00.000Z',
    });
    expect(summary).toEqual({ exercises: 2, sets: 3, reps: 20, volumeKg: 1000, durationMin: 65 });
  });

  it('descarta duraciones sin fin o de más de 6 horas', () => {
    expect(durationMinutes('2026-12-21T18:00:00Z')).toBeUndefined();
    expect(durationMinutes('2026-12-21T08:00:00Z', '2026-12-21T20:00:00Z')).toBeUndefined();
  });
});

describe('récords', () => {
  it('marca solo la mejor serie que supera el récord previo', () => {
    const previous = recordsByExercise([set('bench', 8, 60), set('bench', 5, 65)]); // 1RM 76 / 75,8
    const a = set('bench', 8, 62.5); // 79,2 → récord
    const b = set('bench', 6, 62.5); // 75 → no
    const c = set('squat', 5, 100); // sin historial → no es récord
    const ids = personalRecordSetIds([a, b, c], previous);
    expect([...ids]).toEqual([a.id]);
  });

  it('igualar el récord no cuenta', () => {
    const previous = recordsByExercise([set('bench', 8, 60)]);
    expect(personalRecordSetIds([set('bench', 8, 60)], previous).size).toBe(0);
  });
});

describe('ayudas de UI', () => {
  it('sugiere repetir la última serie o seguir la sesión anterior', () => {
    const last = [set('bench', 8, 60), set('bench', 6, 65)];
    expect(suggestNextSet([], last)).toEqual({ reps: 8, weightKg: 60 });
    expect(suggestNextSet([set('bench', 10, 55)], last)).toEqual({ reps: 10, weightKg: 55 });
    expect(suggestNextSet([], [])).toBeUndefined();
  });

  it('formatea series', () => {
    expect(formatSet({ reps: 8, weightKg: 62.5 })).toBe('62,5 kg × 8');
    expect(formatSet({ reps: 12, weightKg: 0 })).toBe('12 reps');
    expect(formatSetsCompact([set('a', 8, 60), set('a', 8, 60), set('a', 8, 60)])).toBe('3 × 8 · 60 kg');
    expect(formatSetsCompact([set('a', 8, 60), set('a', 6, 62.5)])).toBe('60×8, 62,5×6');
  });

  it('título por grupos musculares', () => {
    expect(sessionTitleFromGroups(['chest', 'arms', 'chest'])).toBe('Pecho · Brazos');
    expect(sessionTitleFromGroups(['chest', 'back', 'legs', 'shoulders'])).toBe('Cuerpo completo');
    expect(sessionTitleFromGroups([])).toBeUndefined();
  });
});

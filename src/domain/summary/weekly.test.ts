import { describe, expect, it } from '@jest/globals';

import { buildWeeklySummary, formatWeekRange, kcalStatus, weekStart, weeklyInsights, type DayInput } from './weekly';

const TARGETS = { kcal: 2500, proteinG: 150 };

const day = (date: string, over: Partial<DayInput> = {}): DayInput => ({
  date,
  kcal: 0,
  proteinG: 0,
  habitsDone: 0,
  habitsTotal: 5,
  habitsCompleted: false,
  workouts: 0,
  volumeKg: 0,
  ...over,
});

describe('semanas', () => {
  it('la semana empieza en lunes (también si hoy es domingo)', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21'); // lunes
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // domingo
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // cruza de año
  });

  it('formatea el rango', () => {
    expect(formatWeekRange('2026-12-14')).toBe('14–20 dic');
    expect(formatWeekRange('2026-11-30')).toBe('30 nov – 6 dic');
    expect(formatWeekRange('2026-12-28')).toBe('28 dic 2026 – 3 ene 2027');
  });
});

describe('buildWeeklySummary', () => {
  it('estado de calorías con ±10 %', () => {
    expect(kcalStatus(0, 2500)).toBe('none');
    expect(kcalStatus(2700, 2500)).toBe('ok');
    expect(kcalStatus(2800, 2500)).toBe('over');
    expect(kcalStatus(2200, 2500)).toBe('under');
  });

  it('las medias ignoran días sin registrar y días futuros', () => {
    const w = buildWeeklySummary(
      '2026-12-14',
      [
        day('2026-12-14', { kcal: 2400, proteinG: 150, workouts: 1, volumeKg: 3000, habitsCompleted: true }),
        day('2026-12-15', { kcal: 2600, proteinG: 100 }),
        day('2026-12-16'), // sin registrar
        day('2026-12-19', { kcal: 9999, workouts: 1, volumeKg: 9999 }), // futuro: no cuenta
      ],
      '2026-12-17',
      TARGETS,
    );
    expect(w.elapsedDays).toBe(3); // hoy (17) aún no cuenta: no ha cumplido los hábitos
    expect(w.loggedDays).toBe(2);
    expect(w.avgKcal).toBe(2500);
    expect(w.avgProteinG).toBe(125);
    expect(w.kcalOnTargetDays).toBe(2);
    expect(w.proteinOnTargetDays).toBe(1);
    expect(w.habitDays).toBe(1);
    expect(w.workouts).toBe(1);
    expect(w.volumeKg).toBe(3000);
    expect(w.days[5].kcalStatus).toBe('future');
    expect(w.days[2].kcalStatus).toBe('none');
    expect(w.days[3].kcalStatus).toBe('today');
  });

  it('hoy se muestra pero no entra en las medias hasta que termina', () => {
    const w = buildWeeklySummary(
      '2026-12-21',
      [day('2026-12-21', { kcal: 196, proteinG: 9, workouts: 1, volumeKg: 1500 })],
      '2026-12-21',
      TARGETS,
    );
    expect(w.loggedDays).toBe(0);
    expect(w.avgKcal).toBe(0);
    expect(w.elapsedDays).toBe(0);
    expect(w.workouts).toBe(1); // lo entrenado hoy sí cuenta
    expect(weeklyInsights(w, TARGETS)[0].text).toContain('acaba de empezar');

    const done = buildWeeklySummary('2026-12-21', [day('2026-12-21', { habitsCompleted: true })], '2026-12-21');
    expect(done.elapsedDays).toBe(1);
    expect(done.habitDays).toBe(1);
  });
});

describe('weeklyInsights', () => {
  const full = (kcal: number, proteinG: number, extra: Partial<DayInput> = {}) =>
    ['14', '15', '16', '17', '18', '19', '20'].map((d) => day(`2026-12-${d}`, { kcal, proteinG, ...extra }));

  it('sin registros pide registrar', () => {
    const w = buildWeeklySummary('2026-12-14', [], '2026-12-21', TARGETS);
    expect(weeklyInsights(w, TARGETS)[0]).toMatchObject({ tone: 'info' });
  });

  it('detecta exceso de calorías y poca proteína', () => {
    const w = buildWeeklySummary('2026-12-14', full(3000, 100), '2026-12-21', TARGETS);
    const texts = weeklyInsights(w, TARGETS).map((i) => i.text);
    expect(texts[0]).toContain('superas tu objetivo de calorías en un 20\u00a0%');
    expect(texts[1]).toContain('Llegaste a la proteína 0 de 7 días');
  });

  it('compara el volumen con la semana anterior solo con la semana completa', () => {
    const prev = buildWeeklySummary('2026-12-07', [day('2026-12-08', { workouts: 3, volumeKg: 10000 })], '2026-12-21');
    const week = buildWeeklySummary(
      '2026-12-14',
      full(2500, 150, { workouts: 1, volumeKg: 1650, habitsCompleted: true }),
      '2026-12-21',
      TARGETS,
    );
    const texts = weeklyInsights(week, TARGETS, prev).map((i) => i.text);
    expect(texts).toContain('7 entrenos; volumen +16\u00a0% respecto a la semana anterior.');
    expect(texts).toContain('Hábitos cumplidos 7 de 7 días.');
  });
});

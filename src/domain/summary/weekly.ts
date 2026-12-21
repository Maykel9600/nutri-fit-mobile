/**
 * Resumen semanal: agrega nutrición, hábitos y entrenos de lunes a domingo.
 * TypeScript puro; la UI solo pinta lo que devuelve `buildWeeklySummary`.
 */
import { addDays, fromDateKey } from '@/domain/diary/dates';
import { msg, type Msg } from '@/domain/message';
import type { MacroTargets } from '@/domain/nutrition/types';

/** Margen para considerar un día "en objetivo" de calorías (±10 %). */
export const KCAL_TOLERANCE = 0.1;
/** Proporción del objetivo de proteína que cuenta como "cumplido" (90 %). */
export const PROTEIN_OK_RATIO = 0.9;

/** Lunes de la semana del día dado (semana europea). */
export function weekStart(dateKey: string): string {
  const day = fromDateKey(dateKey).getDay(); // 0 = domingo
  return addDays(dateKey, -((day + 6) % 7));
}

export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export interface DayInput {
  date: string;
  kcal: number;
  proteinG: number;
  habitsDone: number;
  habitsTotal: number;
  habitsCompleted: boolean;
  workouts: number;
  volumeKg: number;
}

/** `today`: el día en curso; se muestra pero no se juzga ni entra en las medias. */
export type KcalStatus = 'none' | 'under' | 'ok' | 'over' | 'today' | 'future';

export interface DaySummary extends DayInput {
  kcalStatus: KcalStatus;
  proteinOk: boolean;
}

export interface WeeklySummary {
  start: string;
  days: DaySummary[];
  /**
   * Días evaluables: los ya cerrados, más hoy solo si ya cumplió los hábitos
   * (un día a medias no debe contar como fallo).
   */
  elapsedDays: number;
  /** Días cerrados con comidas registradas (base de las medias). */
  loggedDays: number;
  avgKcal: number;
  avgProteinG: number;
  kcalOnTargetDays: number;
  proteinOnTargetDays: number;
  habitDays: number;
  workouts: number;
  volumeKg: number;
}

export function kcalStatus(kcal: number, target: number | undefined): KcalStatus {
  if (kcal <= 0) return 'none';
  if (!target) return 'ok';
  if (kcal > target * (1 + KCAL_TOLERANCE)) return 'over';
  if (kcal < target * (1 - KCAL_TOLERANCE)) return 'under';
  return 'ok';
}

/**
 * Las medias solo cuentan días con comidas registradas: un día sin registrar
 * no es un día de 0 kcal y hundiría la media.
 */
export function buildWeeklySummary(
  start: string,
  input: readonly DayInput[],
  today: string,
  targets?: Pick<MacroTargets, 'kcal' | 'proteinG'>,
): WeeklySummary {
  const byDate = new Map(input.map((d) => [d.date, d]));
  const days: DaySummary[] = weekDays(start).map((date) => {
    const d = byDate.get(date) ?? {
      date,
      kcal: 0,
      proteinG: 0,
      habitsDone: 0,
      habitsTotal: 0,
      habitsCompleted: false,
      workouts: 0,
      volumeKg: 0,
    };
    const future = date > today;
    return {
      ...d,
      kcalStatus: future ? 'future' : date === today ? 'today' : kcalStatus(d.kcal, targets?.kcal),
      proteinOk: !!targets && d.kcal > 0 && d.proteinG >= targets.proteinG * PROTEIN_OK_RATIO,
    };
  });

  const closed = days.filter((d) => d.date < today);
  const current = days.find((d) => d.date === today);
  const elapsed = current?.habitsCompleted ? [...closed, current] : closed;
  const logged = closed.filter((d) => d.kcal > 0);
  const upToToday = days.filter((d) => d.date <= today);
  const avg = (f: (d: DaySummary) => number) =>
    logged.length ? Math.round(logged.reduce((a, d) => a + f(d), 0) / logged.length) : 0;

  return {
    start,
    days,
    elapsedDays: elapsed.length,
    loggedDays: logged.length,
    avgKcal: avg((d) => d.kcal),
    avgProteinG: avg((d) => d.proteinG),
    kcalOnTargetDays: logged.filter((d) => d.kcalStatus === 'ok').length,
    proteinOnTargetDays: logged.filter((d) => d.proteinOk).length,
    habitDays: elapsed.filter((d) => d.habitsCompleted).length,
    // Lo ya entrenado hoy sí cuenta: es un hecho, no una media.
    workouts: upToToday.reduce((a, d) => a + d.workouts, 0),
    volumeKg: Math.round(upToToday.reduce((a, d) => a + d.volumeKg, 0)),
  };
}

export type InsightTone = 'good' | 'warning' | 'info';
export interface Insight {
  tone: InsightTone;
  text: Msg;
}

const pct = (n: number) => Math.round(Math.abs(n) * 100);

/** Hasta 4 conclusiones accionables, de más a menos importante. */
export function weeklyInsights(
  week: WeeklySummary,
  targets?: Pick<MacroTargets, 'kcal' | 'proteinG'>,
  previous?: WeeklySummary,
): Insight[] {
  const out: Insight[] = [];
  const add = (tone: InsightTone, text: Msg) => out.push({ tone, text });

  if (week.loggedDays === 0) {
    const hasToday = week.days.some((d) => d.kcalStatus === 'today' && d.kcal > 0);
    add('info', msg(hasToday ? 'insight.weekStarting' : 'insight.noMeals'));
  } else if (targets) {
    const diff = week.avgKcal / targets.kcal - 1;
    if (diff > KCAL_TOLERANCE) add('warning', msg('insight.kcalOver', { pct: pct(diff) }));
    else if (diff < -KCAL_TOLERANCE) add('warning', msg('insight.kcalUnder', { pct: pct(diff) }));
    else add('good', msg('insight.kcalOk', { pct: pct(KCAL_TOLERANCE) }));

    const params = { n: week.proteinOnTargetDays, total: week.loggedDays };
    if (week.proteinOnTargetDays < Math.ceil(week.loggedDays / 2)) add('warning', msg('insight.proteinLow', params));
    else add('good', msg('insight.proteinOk', params));
  }

  if (week.workouts === 0) {
    if (week.elapsedDays >= 3) add('info', msg('insight.noWorkouts'));
  } else if (previous && previous.volumeKg > 0 && week.days.every((d) => d.kcalStatus !== 'future')) {
    const change = week.volumeKg / previous.volumeKg - 1;
    add(
      change >= 0 ? 'good' : 'info',
      msg('insight.volume', { n: week.workouts, sign: change >= 0 ? '+' : '−', pct: pct(change) }),
    );
  } else if (week.workouts >= 3) add('good', msg('insight.workoutsGood', { n: week.workouts }));
  else add('info', msg('insight.workouts', { n: week.workouts }));

  if (week.elapsedDays > 0) {
    const ratio = week.habitDays / week.elapsedDays;
    add(ratio >= 0.7 ? 'good' : 'info', msg('insight.habits', { n: week.habitDays, total: week.elapsedDays }));
  }

  return out.slice(0, 4);
}

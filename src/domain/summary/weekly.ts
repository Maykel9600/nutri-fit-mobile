/**
 * Resumen semanal: agrega nutrición, hábitos y entrenos de lunes a domingo.
 * TypeScript puro; la UI solo pinta lo que devuelve `buildWeeklySummary`.
 */
import { addDays, fromDateKey } from '@/domain/diary/dates';
import type { MacroTargets } from '@/domain/nutrition/types';

/** Margen para considerar un día "en objetivo" de calorías (±10 %). */
export const KCAL_TOLERANCE = 0.1;
/** Proporción del objetivo de proteína que cuenta como "cumplido" (90 %). */
export const PROTEIN_OK_RATIO = 0.9;

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const WEEKDAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

/** Lunes de la semana del día dado (semana europea). */
export function weekStart(dateKey: string): string {
  const day = fromDateKey(dateKey).getDay(); // 0 = domingo
  return addDays(dateKey, -((day + 6) % 7));
}

export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

/** "15–21 dic", "29 dic – 4 ene" o "29 dic 2025 – 4 ene 2026". */
export function formatWeekRange(start: string): string {
  const a = fromDateKey(start);
  const b = fromDateKey(addDays(start, 6));
  if (a.getFullYear() !== b.getFullYear()) {
    return `${a.getDate()} ${MONTHS[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
  }
  if (a.getMonth() !== b.getMonth()) {
    return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
  }
  return `${a.getDate()}–${b.getDate()} ${MONTHS[a.getMonth()]}`;
}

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
  text: string;
}

/** Espacio de no separación: «20 %» nunca se parte entre líneas. */
const pct = (n: number) => `${Math.round(Math.abs(n) * 100)}\u00a0%`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Hasta 4 conclusiones accionables, de más a menos importante. */
export function weeklyInsights(
  week: WeeklySummary,
  targets?: Pick<MacroTargets, 'kcal' | 'proteinG'>,
  previous?: WeeklySummary,
): Insight[] {
  const out: Insight[] = [];

  if (week.loggedDays === 0) {
    const hasToday = week.days.some((d) => d.kcalStatus === 'today' && d.kcal > 0);
    out.push({
      tone: 'info',
      text: hasToday
        ? 'La semana acaba de empezar: las medias aparecen cuando cierres el primer día.'
        : 'Aún no hay comidas registradas esta semana: añade alguna en Diario para ver tus medias.',
    });
  } else if (targets) {
    const diff = week.avgKcal / targets.kcal - 1;
    if (diff > KCAL_TOLERANCE) {
      out.push({ tone: 'warning', text: `De media superas tu objetivo de calorías en un ${pct(diff)}.` });
    } else if (diff < -KCAL_TOLERANCE) {
      out.push({ tone: 'warning', text: `De media te quedas un ${pct(diff)} por debajo de tu objetivo de calorías.` });
    } else {
      out.push({ tone: 'good', text: 'Tu media de calorías está dentro del objetivo (±10\u00a0%).' });
    }

    if (week.proteinOnTargetDays < Math.ceil(week.loggedDays / 2)) {
      out.push({
        tone: 'warning',
        text: `Llegaste a la proteína ${week.proteinOnTargetDays} de ${plural(week.loggedDays, 'día', 'días')} registrados: prueba a incluir una fuente de proteína en cada comida.`,
      });
    } else {
      out.push({
        tone: 'good',
        text: `Proteína cumplida ${week.proteinOnTargetDays} de ${plural(week.loggedDays, 'día', 'días')} registrados.`,
      });
    }
  }

  if (week.workouts === 0) {
    if (week.elapsedDays >= 3) out.push({ tone: 'info', text: 'Sin entrenos registrados esta semana.' });
  } else if (previous && previous.volumeKg > 0 && week.days.every((d) => d.kcalStatus !== 'future')) {
    const change = week.volumeKg / previous.volumeKg - 1;
    const sign = change >= 0 ? '+' : '−';
    out.push({
      tone: change >= 0 ? 'good' : 'info',
      text: `${plural(week.workouts, 'entreno', 'entrenos')}; volumen ${sign}${pct(change)} respecto a la semana anterior.`,
    });
  } else {
    out.push({
      tone: week.workouts >= 3 ? 'good' : 'info',
      text: `${plural(week.workouts, 'entreno', 'entrenos')} esta semana${week.workouts >= 3 ? ': buena constancia' : ''}.`,
    });
  }

  if (week.elapsedDays > 0) {
    const ratio = week.habitDays / week.elapsedDays;
    out.push({
      tone: ratio >= 0.7 ? 'good' : 'info',
      text: `Hábitos cumplidos ${week.habitDays} de ${plural(week.elapsedDays, 'día', 'días')}.`,
    });
  }

  return out.slice(0, 4);
}

import { addDays } from '@/domain/diary/dates';
import type { UserProfile } from '@/domain/nutrition/types';

export type HabitKind = 'boolean' | 'quantity';

export interface Habit {
  id: string;
  label: string;
  kind: HabitKind;
  unit?: string;
  /** Solo en hábitos de cantidad. */
  dailyTarget?: number;
  sortOrder: number;
}

/** Valores registrados por día: `{ '2026-12-21': { water: 1500, creatine: 1 } }`. */
export type ValuesByDate = Record<string, Record<string, number>>;

/** Proporción de hábitos que hay que cumplir para que el día cuente en la racha. */
export const DAY_GOAL_RATIO = 0.8;
/** Hasta dónde se mira hacia atrás para rachas (y rango de datos que se carga). */
export const STREAK_LOOKBACK_DAYS = 400;

/** Paso de los botones −/+ y máximo admitido por hábito de cantidad. */
export const QUANTITY_RULES: Record<string, { step: number; max: number }> = {
  water: { step: 250, max: 10000 },
  steps: { step: 1000, max: 100000 },
  sleep: { step: 0.5, max: 24 },
};
const DEFAULT_RULE = { step: 1, max: 100000 };
export const quantityRule = (habitId: string) => QUANTITY_RULES[habitId] ?? DEFAULT_RULE;

/** Agua: 35 ml/kg (igual que la guía de hidratación), redondeado a 100 ml. */
export function personalizeHabits(habits: readonly Habit[], profile: UserProfile | null): Habit[] {
  return habits.map((h) =>
    h.id === 'water' && profile ? { ...h, dailyTarget: Math.round((profile.weightKg * 35) / 100) * 100 } : h,
  );
}

export function isHabitDone(habit: Habit, value: number | undefined): boolean {
  if (!value || value <= 0) return false;
  if (habit.kind === 'boolean') return true;
  return value >= (habit.dailyTarget ?? 0);
}

/** Recorta y redondea un valor de cantidad (sin negativos ni valores absurdos). */
export function clampQuantity(habitId: string, value: number): number {
  const { step, max } = quantityRule(habitId);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const decimals = step < 1 ? 10 : 1;
  return Math.min(max, Math.round(value * decimals) / decimals);
}

export const requiredForDay = (total: number) => Math.ceil(total * DAY_GOAL_RATIO);

export interface DayStatus {
  done: number;
  total: number;
  required: number;
  completed: boolean;
}

export function dayStatus(habits: readonly Habit[], values: Record<string, number> | undefined): DayStatus {
  const done = habits.filter((h) => isHabitDone(h, values?.[h.id])).length;
  const required = requiredForDay(habits.length);
  return { done, total: habits.length, required, completed: habits.length > 0 && done >= required };
}

/**
 * Días seguidos que cumplen `isComplete`, terminando hoy.
 * Si hoy aún no se ha cumplido, la racha sigue viva y se cuenta desde ayer.
 */
function countStreak(today: string, isComplete: (date: string) => boolean): number {
  let date = isComplete(today) ? today : addDays(today, -1);
  let streak = 0;
  while (streak < STREAK_LOOKBACK_DAYS && isComplete(date)) {
    streak++;
    date = addDays(date, -1);
  }
  return streak;
}

export function currentStreak(habits: readonly Habit[], byDate: ValuesByDate, today: string): number {
  return countStreak(today, (d) => dayStatus(habits, byDate[d]).completed);
}

export function habitStreak(habit: Habit, byDate: ValuesByDate, today: string): number {
  return countStreak(today, (d) => isHabitDone(habit, byDate[d]?.[habit.id]));
}

/** Mejor racha histórica dentro del rango cargado. */
export function bestStreak(habits: readonly Habit[], byDate: ValuesByDate, today: string): number {
  let best = 0;
  let run = 0;
  for (let i = STREAK_LOOKBACK_DAYS - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    run = dayStatus(habits, byDate[d]).completed ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Claves de los últimos `n` días, del más antiguo a hoy. */
export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

export function toValuesByDate(logs: readonly { date: string; habitId: string; value: number }[]): ValuesByDate {
  const out: ValuesByDate = {};
  for (const l of logs) (out[l.date] ??= {})[l.habitId] = l.value;
  return out;
}

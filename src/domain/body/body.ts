/**
 * Peso, medidas y gasto real. TypeScript puro: sin React ni SQLite.
 *
 * La idea (la misma que usan las apps de gasto adaptativo): el peso de un día es ruido, su tendencia
 * no. Con la tendencia y lo que se ha comido se despeja el gasto: lo ingerido menos lo que cambió la
 * reserva del cuerpo. Solo se da un número cuando los datos lo sostienen, y siempre con su margen.
 */
import { addDays, fromDateKey } from '@/domain/diary/dates';
import { msg, type Msg } from '@/domain/message';
import { type DecimalSeparator, parseDecimal, round1 } from '@/domain/numbers';
import { buildNutritionPlan, calculateBmi, calculateBmr, formulaTdee } from '@/domain/nutrition/calculations';
import type { MacroTargets, UserProfile } from '@/domain/nutrition/types';

export const BODY_FIELDS = ['weightKg', 'waistCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'] as const;
export type BodyField = (typeof BODY_FIELDS)[number];

/** Un registro por día: volver a pesarse corrige el de hoy. */
export type BodyLog = { date: string } & Partial<Record<BodyField, number>>;

export const BODY_LIMITS: Record<BodyField, { min: number; max: number }> = {
  weightKg: { min: 35, max: 300 },
  waistCm: { min: 40, max: 250 },
  hipCm: { min: 40, max: 250 },
  chestCm: { min: 40, max: 250 },
  armCm: { min: 10, max: 100 },
  thighCm: { min: 20, max: 150 },
};

export type BodyForm = Record<BodyField, string>;
export type BodyErrors = Partial<Record<BodyField, Msg>>;

export function validateBodyForm(
  form: BodyForm,
  decimal: DecimalSeparator = ',',
): { ok: true; values: Partial<Record<BodyField, number>> } | { ok: false; errors: BodyErrors } {
  const errors: BodyErrors = {};
  const values: Partial<Record<BodyField, number>> = {};
  for (const field of BODY_FIELDS) {
    if (!form[field].trim()) continue;
    const n = parseDecimal(form[field], decimal);
    const { min, max } = BODY_LIMITS[field];
    if (n === null) errors[field] = msg('error.number');
    else if (n < min || n > max) errors[field] = msg('error.range', { min, max });
    else values[field] = round1(n);
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  if (Object.keys(values).length === 0) return { ok: false, errors: { weightKg: msg('error.required') } };
  return { ok: true, values };
}

export interface Point {
  date: string;
  value: number;
}

/** Días enteros entre dos claves (a mediodía local, así un cambio de hora no descuadra). */
export const daysBetween = (from: string, to: string) =>
  Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86_400_000);

export const pointsOf = (logs: readonly BodyLog[], field: BodyField): Point[] =>
  logs
    .flatMap((l) => (l[field] === undefined ? [] : [{ date: l.date, value: l[field] }]))
    .sort((a, b) => a.date.localeCompare(b.date));

/** Con 0,1 la línea iba medio kilo por detrás al adelgazar; con 0,2 un día raro sigue moviéndola solo un quinto. */
const SMOOTHING = 0.2;

/** Media móvil exponencial. Tras varios días sin pesarse, el dato nuevo pesa más. */
export function trend(points: readonly Point[]): Point[] {
  let value = 0;
  return points.map((p, i) => {
    if (i === 0) value = p.value;
    else {
      const gap = Math.max(1, daysBetween(points[i - 1].date, p.date));
      value += (p.value - value) * (1 - (1 - SMOOTHING) ** gap);
    }
    return { date: p.date, value: Math.round(value * 100) / 100 };
  });
}

/** Recta de mínimos cuadrados: pendiente por día y su error típico. */
export function slopePerDay(points: readonly Point[]): { slope: number; error: number } | undefined {
  const n = points.length;
  if (n < 3) return undefined;
  const xs = points.map((p) => daysBetween(points[0].date, p.date));
  const mx = xs.reduce((a, x) => a + x, 0) / n;
  const my = points.reduce((a, p) => a + p.value, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (sxx === 0) return undefined;
  const slope = points.reduce((a, p, i) => a + (xs[i] - mx) * (p.value - my), 0) / sxx;
  const residual = points.reduce((a, p, i) => a + (p.value - my - slope * (xs[i] - mx)) ** 2, 0);
  return { slope, error: Math.sqrt(residual / (n - 2) / sxx) };
}

/** Ventana de análisis: cuatro semanas, suficiente para tapar agua y ciclo menstrual. */
export const WINDOW_DAYS = 28;
const RATE_MIN = { points: 4, days: 10 };

const inWindow = (points: readonly Point[], today: string) =>
  points.filter((p) => p.date >= addDays(today, -WINDOW_DAYS) && p.date <= today);

/** kg por semana de las últimas cuatro semanas; `undefined` si aún no hay base. */
export function weeklyRate(points: readonly Point[], today: string): number | undefined {
  const recent = inWindow(points, today);
  if (recent.length < RATE_MIN.points || daysBetween(recent[0].date, recent.at(-1)!.date) < RATE_MIN.days) return undefined;
  return Math.round(slopePerDay(recent)!.slope * 7 * 100) / 100;
}

// ---------------------------------------------------------------------------
// Gasto energético medido
// ---------------------------------------------------------------------------

/** Energía aproximada de un kilo de peso perdido o ganado. */
const KCAL_PER_KG = 7700;
export const EXPENDITURE_NEEDS = { weighIns: 8, days: 14, loggedRatio: 0.8 } as const;
/** Con más margen que este, el número no serviría para decidir nada. */
const MAX_MARGIN = 400;
/** Más lejos de la fórmula suele significar comidas sin registrar, no un metabolismo especial. */
const MAX_DEVIATION = 0.35;

export type Expenditure =
  | { kind: 'collecting'; weighIns: number; days: number; loggedDays: number; neededLogged: number }
  | { kind: 'noisy' }
  | { kind: 'implausible' }
  | { kind: 'ready'; kcal: number; margin: number; days: number };

interface ExpenditureInput {
  profile: UserProfile;
  weights: readonly Point[];
  /** kcal registradas por día. */
  intake: readonly { date: string; kcal: number }[];
  today: string;
}

export function estimateExpenditure({ profile, weights, intake, today }: ExpenditureInput): Expenditure {
  const recent = inWindow(weights, today);
  const first = recent[0]?.date ?? today;
  const last = recent.at(-1)?.date ?? today;
  const days = daysBetween(first, last);
  // El peso de un día refleja lo comido hasta el anterior. Un día a medio registrar no es un día de dieta.
  const complete = calculateBmr(profile) * 0.5;
  const logged = intake.filter((d) => d.date >= first && d.date < last && d.kcal >= complete);
  const neededLogged = Math.ceil(Math.max(days, EXPENDITURE_NEEDS.days) * EXPENDITURE_NEEDS.loggedRatio);

  if (recent.length < EXPENDITURE_NEEDS.weighIns || days < EXPENDITURE_NEEDS.days || logged.length < neededLogged) {
    return { kind: 'collecting', weighIns: recent.length, days, loggedDays: logged.length, neededLogged };
  }

  const { slope, error } = slopePerDay(recent)!;
  const mean = logged.reduce((a, d) => a + d.kcal, 0) / logged.length;
  const variance = logged.reduce((a, d) => a + (d.kcal - mean) ** 2, 0) / (logged.length - 1);
  // Los días sin registrar añaden duda; si están todos, la media de lo comido es exacta.
  const intakeError = Math.sqrt((variance / logged.length) * Math.max(0, 1 - logged.length / days));
  const margin = 1.96 * Math.hypot(error * KCAL_PER_KG, intakeError);
  if (margin > MAX_MARGIN) return { kind: 'noisy' };

  const kcal = mean - slope * KCAL_PER_KG;
  if (Math.abs(kcal / formulaTdee(profile) - 1) > MAX_DEVIATION) return { kind: 'implausible' };
  return { kind: 'ready', kcal: Math.round(kcal / 10) * 10, margin: Math.max(10, Math.round(margin / 10) * 10), days };
}

// ---------------------------------------------------------------------------
// Revisión del objetivo
// ---------------------------------------------------------------------------

export interface CheckIn {
  profile: UserProfile;
  before: MacroTargets;
  after: MacroTargets;
}

/** Cambio que propondría la app con los datos de hoy, o nada si no merece la pena. Nunca se aplica solo. */
export function checkIn(profile: UserProfile, trendKg: number | undefined, expenditure: Expenditure): CheckIn | undefined {
  if (profile.age < 18) return undefined;
  const next: UserProfile = {
    ...profile,
    weightKg: trendKg === undefined ? profile.weightKg : round1(trendKg),
    ...(expenditure.kind === 'ready' ? { measuredTdee: expenditure.kcal } : {}),
  };
  const before = buildNutritionPlan(profile).targets;
  const after = buildNutritionPlan(next).targets;
  const worthIt = Math.abs(after.kcal - before.kcal) >= 50 || Math.abs(next.weightKg - profile.weightKg) >= 1;
  return worthIt ? { profile: next, before, after } : undefined;
}

// ---------------------------------------------------------------------------
// Peso objetivo y avisos
// ---------------------------------------------------------------------------

export const HEALTHY_BMI_MIN = 18.5;

export type GoalWeightResult = { ok: true; value: number | undefined } | { ok: false; error: Msg };

/** Vacío = sin objetivo. No se acepta un peso por debajo del rango saludable. */
export function parseGoalWeight(raw: string, heightCm: number, decimal: DecimalSeparator = ','): GoalWeightResult {
  if (!raw.trim()) return { ok: true, value: undefined };
  const n = parseDecimal(raw, decimal);
  const { min, max } = BODY_LIMITS.weightKg;
  if (n === null) return { ok: false, error: msg('error.number') };
  if (n < min || n > max) return { ok: false, error: msg('error.range', { min, max }) };
  if (calculateBmi(n, heightCm) < HEALTHY_BMI_MIN) {
    const kg = Math.ceil(HEALTHY_BMI_MIN * (heightCm / 100) ** 2 * 10) / 10;
    return { ok: false, error: msg('progress.error.underweight', { kg }) };
  }
  return { ok: true, value: round1(n) };
}

/** Semanas hasta el objetivo al ritmo actual; `undefined` si no se avanza hacia él o falta demasiado. */
export function weeksToGoal(currentKg: number, goalKg: number, ratePerWeek: number | undefined): number | undefined {
  const left = goalKg - currentKg;
  if (Math.abs(left) < 0.3) return 0;
  if (!ratePerWeek || Math.abs(ratePerWeek) < 0.05 || Math.sign(left) !== Math.sign(ratePerWeek)) return undefined;
  const weeks = Math.ceil(left / ratePerWeek);
  return weeks <= 104 ? weeks : undefined;
}

export function bodyWarnings(profile: UserProfile, trendKg: number | undefined, rate: number | undefined): Msg[] {
  const out: Msg[] = [];
  if (profile.age < 18) out.push(msg('progress.warn.minor'));
  if (trendKg === undefined) return out;
  if (profile.age >= 18 && calculateBmi(trendKg, profile.heightCm) < HEALTHY_BMI_MIN) out.push(msg('progress.warn.underweight'));
  if (rate !== undefined && rate < -0.01 * trendKg) out.push(msg('progress.warn.fast'));
  return out;
}

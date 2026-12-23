/**
 * Datos de demostración deterministas (misma semilla → mismos datos) para enseñar la app
 * sin tener que registrar dos semanas a mano. Funciones puras: el repositorio los inserta.
 *
 * Todos los ids llevan el prefijo `demo-` (y los alimentos `custom:demo-`) para poder
 * borrarlos después sin tocar los datos del usuario.
 */
import { addDays, fromDateKey } from '@/domain/diary/dates';
import { buildMealEntry } from '@/domain/diary/diary';
import type { MealEntry, MealType } from '@/domain/diary/types';
import type { Food } from '@/domain/foods/types';
import type { Locale } from '@/i18n/i18n';

export const DEMO_DAYS = 13;
export const DEMO_PREFIX = 'demo-';

/** PRNG pequeño y determinista (mulberry32). */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const food = (key: string, name: string, kcal: number, proteinG: number, carbsG: number, fatG: number, fiberG: number): Food => ({
  id: `custom:demo-${key}`,
  source: 'custom',
  sourceId: `demo-${key}`,
  name,
  per100g: { kcal, proteinG, carbsG, fatG, fiberG },
});

export const DEMO_FOODS = {
  oats: food('oats', 'Copos de avena', 372, 13.5, 58.7, 7, 10),
  yogurt: food('yogurt', 'Yogur griego ligero', 60, 10, 4, 0.5, 0),
  banana: food('banana', 'Plátano', 89, 1.1, 22.8, 0.3, 2.6),
  chicken: food('chicken', 'Pechuga de pollo a la plancha', 165, 31, 0, 3.6, 0),
  rice: food('rice', 'Arroz blanco cocido', 130, 2.7, 28, 0.3, 0.4),
  oil: food('oil', 'Aceite de oliva virgen extra', 884, 0, 0, 100, 0),
  bread: food('bread', 'Pan integral', 247, 13, 41, 3.4, 7),
  egg: food('egg', 'Huevo cocido', 155, 13, 1.1, 11, 0),
  apple: food('apple', 'Manzana', 52, 0.3, 14, 0.2, 2.4),
  salmon: food('salmon', 'Salmón al horno', 206, 22, 0, 12, 0),
  lentils: food('lentils', 'Lentejas cocidas', 116, 9, 20, 0.4, 7.9),
  pasta: food('pasta', 'Pasta cocida', 158, 5.8, 31, 0.9, 1.8),
  tuna: food('tuna', 'Atún al natural', 116, 26, 0, 1, 0),
} as const;

type FoodKey = keyof typeof DEMO_FOODS;

const DEMO_FOODS_EN: Record<FoodKey, string> = {
  oats: 'Rolled oats',
  yogurt: 'Light Greek yogurt',
  banana: 'Banana',
  chicken: 'Grilled chicken breast',
  rice: 'Cooked white rice',
  oil: 'Extra virgin olive oil',
  bread: 'Wholemeal bread',
  egg: 'Boiled egg',
  apple: 'Apple',
  salmon: 'Baked salmon',
  lentils: 'Cooked lentils',
  pasta: 'Cooked pasta',
  tuna: 'Tuna in water',
};

const demoFood = (key: FoodKey, locale: Locale): Food =>
  locale === 'en' ? { ...DEMO_FOODS[key], name: DEMO_FOODS_EN[key] } : DEMO_FOODS[key];

/** Menú base ≈ 2.500 kcal; se escala al objetivo del usuario con variación diaria. */
const MENUS: Record<MealType, [FoodKey, number][][]> = {
  breakfast: [
    [['oats', 90], ['yogurt', 170], ['banana', 130]],
    [['bread', 100], ['egg', 120], ['banana', 120]],
  ],
  lunch: [
    [['chicken', 150], ['rice', 340], ['oil', 15]],
    [['tuna', 120], ['pasta', 340], ['oil', 15]],
  ],
  snack: [
    [['bread', 80], ['egg', 100], ['apple', 150]],
    [['yogurt', 250], ['oats', 40], ['apple', 150]],
  ],
  dinner: [
    [['salmon', 140], ['lentils', 250], ['oil', 10]],
    [['chicken', 130], ['lentils', 260], ['oil', 12]],
  ],
};
const BASE_KCAL = 2500;
const MEAL_HOURS: Record<MealType, number> = { breakfast: 8, lunch: 14, snack: 18, dinner: 21 };

interface SetPlan {
  exerciseId: string;
  sets: number;
  reps: number;
  /** Peso de la primera semana; la segunda sube `step` (sobrecarga progresiva). */
  kg: number;
  step?: number;
}

const ROUTINES: Record<number, { name: Record<Locale, string>; plan: SetPlan[] }> = {
  1: {
    name: { es: 'Empuje', en: 'Push' },
    plan: [
      { exerciseId: 'ex-bench', sets: 3, reps: 8, kg: 60, step: 2.5 },
      { exerciseId: 'ex-ohp', sets: 3, reps: 8, kg: 37.5, step: 2.5 },
      { exerciseId: 'ex-incline-db', sets: 3, reps: 10, kg: 22, step: 2 },
      { exerciseId: 'ex-triceps', sets: 3, reps: 12, kg: 25 },
    ],
  },
  2: {
    name: { es: 'Pierna', en: 'Legs' },
    plan: [
      { exerciseId: 'ex-squat', sets: 4, reps: 6, kg: 80, step: 5 },
      { exerciseId: 'ex-rdl', sets: 3, reps: 8, kg: 70, step: 5 },
      { exerciseId: 'ex-leg-press', sets: 3, reps: 10, kg: 140, step: 10 },
      { exerciseId: 'ex-calf', sets: 3, reps: 12, kg: 60 },
    ],
  },
  4: {
    name: { es: 'Tirón', en: 'Pull' },
    plan: [
      { exerciseId: 'ex-deadlift', sets: 3, reps: 5, kg: 100, step: 5 },
      { exerciseId: 'ex-pullup', sets: 4, reps: 6, kg: 0 },
      { exerciseId: 'ex-row', sets: 3, reps: 8, kg: 60, step: 2.5 },
      { exerciseId: 'ex-curl', sets: 3, reps: 10, kg: 12 },
    ],
  },
  6: {
    name: { es: 'Cuerpo completo', en: 'Full body' },
    plan: [
      { exerciseId: 'ex-squat', sets: 3, reps: 8, kg: 70, step: 2.5 },
      { exerciseId: 'ex-bench', sets: 3, reps: 10, kg: 52.5, step: 2.5 },
      { exerciseId: 'ex-lat-pulldown', sets: 3, reps: 10, kg: 50, step: 2.5 },
      { exerciseId: 'ex-hanging-raise', sets: 3, reps: 12, kg: 0 },
    ],
  },
};

export interface DemoSession {
  id: string;
  date: string;
  name: string;
  startedAt: string;
  finishedAt: string;
  sets: { id: string; exerciseId: string; setIndex: number; reps: number; weightKg: number }[];
}

export interface DemoHabitLog {
  date: string;
  habitId: string;
  value: number;
}

export interface DemoData {
  foods: Food[];
  meals: MealEntry[];
  sessions: DemoSession[];
  habitLogs: DemoHabitLog[];
}

/** ISO de una hora local de ese día. */
const at = (date: string, hour: number, minute = 0) => {
  const d = fromDateKey(date);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

/** Pesajes de casi todos los días, con el ruido normal y una bajada suave que acaba en `weightKg`. */
export function demoWeights(today: string, weightKg: number, seed = 7): { date: string; weightKg: number }[] {
  const rand = seededRandom(seed);
  return Array.from({ length: DEMO_DAYS }, (_, i) => ({
    date: addDays(today, i - DEMO_DAYS),
    weightKg: Math.round((weightKg + (DEMO_DAYS - 1 - i) * 0.06 + (rand() - 0.5) * 0.8) * 10) / 10,
  })).filter((_, i) => i % 5 !== 3);
}

const round = (n: number, step: number) => Math.round(n / step) * step;

/**
 * Genera los `DEMO_DAYS` días anteriores a `today` (hoy queda libre para el usuario).
 * `skipDates` excluye días que ya tienen datos reales.
 */
export function generateDemoData(opts: {
  today: string;
  locale?: Locale;
  targetKcal?: number;
  waterTargetMl?: number;
  seed?: number;
  skipMealDates?: ReadonlySet<string>;
  skipWorkoutDates?: ReadonlySet<string>;
}): DemoData {
  const locale = opts.locale ?? 'es';
  const rand = seededRandom(opts.seed ?? 42);
  const between = (min: number, max: number) => min + rand() * (max - min);
  const scaleBase = (opts.targetKcal ?? BASE_KCAL) / BASE_KCAL;
  const water = opts.waterTargetMl ?? 2500;

  const meals: MealEntry[] = [];
  const sessions: DemoSession[] = [];
  const habitLogs: DemoHabitLog[] = [];
  const firstDay = addDays(opts.today, -DEMO_DAYS);

  for (let i = 0; i < DEMO_DAYS; i++) {
    const date = addDays(firstDay, i);
    const weekday = fromDateKey(date).getDay();
    const secondWeek = i >= 7;

    // --- Comidas: algún día "libre" por encima y alguno flojo por debajo.
    if (!opts.skipMealDates?.has(date)) {
      const dayFactor = scaleBase * (weekday === 6 ? between(1.12, 1.22) : between(0.9, 1.1));
      const skipSnack = rand() < 0.15;
      for (const meal of ['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]) {
        if (meal === 'snack' && skipSnack) continue;
        const options = MENUS[meal];
        const menu = options[Math.floor(rand() * options.length)];
        menu.forEach(([key, grams], idx) => {
          meals.push(
            buildMealEntry({
              id: `${DEMO_PREFIX}meal-${date}-${meal}-${idx}`,
              food: demoFood(key, locale),
              grams: Math.max(5, round(grams * dayFactor, 5)),
              meal,
              date,
              createdAt: at(date, MEAL_HOURS[meal], idx),
            }),
          );
        });
      }
    }

    // --- Entreno: L, M, J y S.
    const routine = ROUTINES[weekday];
    let trained = false;
    if (routine && !opts.skipWorkoutDates?.has(date)) {
      trained = true;
      const startMin = Math.floor(between(0, 60));
      const sessionId = `${DEMO_PREFIX}ws-${date}`;
      const sets: DemoSession['sets'] = [];
      for (const p of routine.plan) {
        const kg = p.kg + (secondWeek ? (p.step ?? 0) : 0);
        for (let s = 1; s <= p.sets; s++) {
          // La última serie a veces sale con una repetición menos: datos más creíbles.
          const reps = s === p.sets && rand() < 0.4 ? p.reps - 1 : p.reps;
          sets.push({ id: `${sessionId}-${p.exerciseId}-${s}`, exerciseId: p.exerciseId, setIndex: s, reps, weightKg: kg });
        }
      }
      const duration = Math.floor(between(50, 75));
      sessions.push({
        id: sessionId,
        date,
        name: routine.name[locale],
        startedAt: at(date, 18, startMin),
        finishedAt: at(date, 18, startMin + duration),
        sets,
      });
    }

    // --- Hábitos.
    habitLogs.push(
      // Constancia alta pero no perfecta: la mayoría de días cumplen 4 de 5.
      { date, habitId: 'water', value: round(water * between(0.9, 1.25), 100) },
      { date, habitId: 'steps', value: round(between(7000, 13000), 100) },
      { date, habitId: 'sleep', value: round(between(6.75, 8.5), 0.25) },
    );
    if (rand() < 0.9) habitLogs.push({ date, habitId: 'creatine', value: 1 });
    if (trained) habitLogs.push({ date, habitId: 'workout', value: 1 });
  }

  return { foods: (Object.keys(DEMO_FOODS) as FoodKey[]).map((key) => demoFood(key, locale)), meals, sessions, habitLogs };
}

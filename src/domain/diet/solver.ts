/**
 * Ajuste de cantidades: búsqueda local determinista sobre cantidades realistas. No busca el óptimo
 * matemático (400 g de pollo y nada más), sino acercarse al objetivo sin raciones extrañas.
 */
import type { PortionNutrients } from '@/domain/foods/portion';
import type { Goal, MacroTargets } from '@/domain/nutrition/types';

export interface Variable {
  /** Cantidades posibles, de menor a mayor. */
  options: readonly number[];
  /** Nutrientes por cada unidad de cantidad. */
  per1: PortionNutrients;
  /** Cantidad habitual: desempata entre soluciones parecidas. */
  typical: number;
  /** Comida a la que pertenece. */
  meal: number;
}

export interface Problem {
  variables: readonly Variable[];
  /** Objetivo de cada comida, por índice. */
  mealTargets: readonly MacroTargets[];
  dayTarget: MacroTargets;
  goal: Goal;
}

type Totals = [kcal: number, protein: number, carbs: number, fat: number];

/** Error frente al objetivo, en proporción a su energía. Pasarse y quedarse corto no pesan igual. */
function error([kcal, protein, carbs, fat]: Totals, t: MacroTargets, goal: Goal): number {
  const base = Math.max(100, t.kcal);
  const e = (kcal - t.kcal) / base;
  const p = ((protein - t.proteinG) * 4) / base;
  const c = ((carbs - t.carbsG) * 4) / base;
  const f = ((fat - t.fatG) * 9) / base;
  return (
    e * e * (goal === 'cut' && e > 0 ? 4 : 3) +
    p * p * (p < 0 ? 4 : 2.5) +
    c * c * 0.7 +
    // En volumen, la energía extra debe venir de los carbohidratos y no de la grasa.
    f * f * (f < 0 ? 0.8 : goal === 'bulk' ? 5 : 2)
  );
}

const COMFORT = 0.004;
/** Pequeño coste por ingrediente: uno opcional solo entra si de verdad acerca al objetivo. */
const PRESENCE = 0.001;

export function solve({ variables, mealTargets, dayTarget, goal }: Problem): number[] {
  const pick = variables.map((v) => nearest(v.options, v.typical));
  const byMeal = mealTargets.map((_, m) => variables.flatMap((v, i) => (v.meal === m ? [i] : [])));

  const totals = (indexes: readonly number[]): Totals => {
    const t: Totals = [0, 0, 0, 0];
    for (const i of indexes) {
      const { options, per1 } = variables[i];
      const x = options[pick[i]];
      t[0] += per1.kcal * x;
      t[1] += per1.proteinG * x;
      t[2] += per1.carbsG * x;
      t[3] += per1.fatG * x;
    }
    return t;
  };
  const comfort = (indexes: readonly number[]) =>
    indexes.reduce((a, i) => {
      const { options, typical } = variables[i];
      const x = options[pick[i]];
      if (x === 0) return a;
      const d = (x - typical) / options[options.length - 1];
      return a + PRESENCE + COMFORT * d * d;
    }, 0);

  // La búsqueda repite muchas combinaciones: cada comida se calcula una sola vez por combinación.
  const memo = mealTargets.map(() => new Map<number, { totals: Totals; cost: number }>());
  const evaluate = (m: number) => {
    let key = 0;
    for (const i of byMeal[m]) key = key * variables[i].options.length + pick[i];
    let hit = memo[m].get(key);
    if (!hit) {
      const t = totals(byMeal[m]);
      hit = { totals: t, cost: error(t, mealTargets[m], goal) + comfort(byMeal[m]) };
      memo[m].set(key, hit);
    }
    return hit;
  };

  // 1. Cada comida por separado.
  byMeal.forEach((indexes, m) => descend(variables, pick, indexes, () => evaluate(m).cost, Infinity));

  // 2. El día entero: corrige los redondeos de unas comidas con otras.
  const all = variables.map((_, i) => i);
  const dayCost = () => {
    const sum: Totals = [0, 0, 0, 0];
    let meals = 0;
    for (let m = 0; m < byMeal.length; m++) {
      const { totals: t, cost } = evaluate(m);
      for (let k = 0; k < 4; k++) sum[k] += t[k];
      meals += cost;
    }
    return error(sum, dayTarget, goal) * 12 + meals * 0.4;
  };
  descend(variables, pick, all, dayCost, 2);

  return pick.map((p, i) => variables[i].options[p]);
}

function nearest(options: readonly number[], value: number): number {
  let best = 0;
  options.forEach((o, i) => {
    if (Math.abs(o - value) < Math.abs(options[best] - value)) best = i;
  });
  return best;
}

const EPS = 1e-9;
const MAX_ROUNDS = 60;

/** Mejora `pick` cambiando una cantidad o dos a la vez, hasta que ningún cambio ayude. */
function descend(
  variables: readonly Variable[],
  pick: number[],
  indexes: readonly number[],
  cost: () => number,
  reach: number,
): void {
  let best = cost();
  const attempt = (i: number, value: number) => {
    const last = variables[i].options.length - 1;
    if (value < 0 || value > last || value === pick[i]) return false;
    const before = pick[i];
    pick[i] = value;
    const c = cost();
    if (c < best - EPS) {
      best = c;
      return true;
    }
    pick[i] = before;
    return false;
  };

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let improved = false;
    for (const i of indexes) {
      const from = Math.max(0, pick[i] - reach);
      const to = Math.min(variables[i].options.length - 1, pick[i] + reach);
      for (let v = from; v <= to; v++) improved = attempt(i, v) || improved;
    }
    for (let a = 0; a < indexes.length; a++) {
      for (let b = a + 1; b < indexes.length; b++) {
        const [i, j] = [indexes[a], indexes[b]];
        for (const di of [-1, 1]) {
          for (const dj of [-1, 1]) {
            const before = pick[i];
            const next = before + di;
            if (next < 0 || next >= variables[i].options.length) continue;
            pick[i] = next;
            if (attempt(j, pick[j] + dj)) improved = true;
            else pick[i] = before;
          }
        }
      }
    }
    if (!improved) return;
  }
}

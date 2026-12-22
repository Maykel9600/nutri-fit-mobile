import type { MacroTargets } from '@/domain/nutrition/types';

import type { MealsPerDay, SlotKey, SlotTargets } from './types';

/** Parte del día en cada hueco. La proteína se reparte de forma más uniforme que la energía. */
const SHARES: Record<MealsPerDay, readonly { slot: SlotKey; kcal: number; protein: number }[]> = {
  3: [
    { slot: 'breakfast', kcal: 0.28, protein: 0.3 },
    { slot: 'lunch', kcal: 0.4, protein: 0.37 },
    { slot: 'dinner', kcal: 0.32, protein: 0.33 },
  ],
  4: [
    { slot: 'breakfast', kcal: 0.25, protein: 0.24 },
    { slot: 'lunch', kcal: 0.34, protein: 0.32 },
    { slot: 'afternoon', kcal: 0.14, protein: 0.16 },
    { slot: 'dinner', kcal: 0.27, protein: 0.28 },
  ],
  5: [
    { slot: 'breakfast', kcal: 0.22, protein: 0.21 },
    { slot: 'morning', kcal: 0.11, protein: 0.13 },
    { slot: 'lunch', kcal: 0.31, protein: 0.28 },
    { slot: 'afternoon', kcal: 0.12, protein: 0.13 },
    { slot: 'dinner', kcal: 0.24, protein: 0.25 },
  ],
};

export const slotsFor = (n: MealsPerDay): SlotKey[] => SHARES[n].map((s) => s.slot);

/** Reparte un entero según pesos (método del resto mayor): la suma es siempre exactamente `total`. */
export function apportion(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (weights.length === 0) return [];
  const exact = weights.map((w) => (total * (sum > 0 ? w : 1)) / (sum > 0 ? sum : weights.length));
  const out = exact.map(Math.floor);
  const left = Math.round(total) - out.reduce((a, n) => a + n, 0);
  exact
    .map((e, i) => ({ i, rest: e - out[i] }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
    .slice(0, left)
    .forEach(({ i }) => (out[i] += 1));
  return out;
}

/**
 * Objetivo de cada comida. `slots` limita el reparto a unos huecos (los no fijados): sus pesos se
 * reescalan para cubrir todo `total`.
 */
export function splitTargets(total: MacroTargets, n: MealsPerDay, slots: readonly SlotKey[] = slotsFor(n)): SlotTargets[] {
  const shares = SHARES[n].filter((s) => slots.includes(s.slot));
  const kcal = apportion(total.kcal, shares.map((s) => s.kcal));
  const protein = apportion(total.proteinG, shares.map((s) => s.protein));
  const fat = apportion(total.fatG, shares.map((s) => s.kcal));
  // Los carbohidratos ocupan la energía que dejan libre la proteína y la grasa de cada comida.
  const carbs = apportion(
    total.carbsG,
    shares.map((_, i) => Math.max(0, kcal[i] - protein[i] * 4 - fat[i] * 9)),
  );
  return shares.map((s, i) => ({
    slot: s.slot,
    targets: { kcal: kcal[i], proteinG: protein[i], carbsG: carbs[i], fatG: fat[i] },
  }));
}

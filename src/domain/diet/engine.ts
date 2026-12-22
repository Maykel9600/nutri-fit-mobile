/**
 * Motor de sugerencias. Determinista: sin azar ni reloj, las mismas entradas dan el mismo plan.
 * Orientativo y educativo: reparte un objetivo ya calculado, no prescribe una dieta.
 */
import type { MealType } from '@/domain/diary/types';
import type { StoredFood } from '@/domain/foods/types';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import type { Goal, MacroTargets, UserProfile } from '@/domain/nutrition/types';
import { type Recipe, recipePerServing } from '@/domain/recipes/recipes';

import { BASIC_FOODS, CLASHES, EVERYDAY, isBasicId, SUBSTITUTE_FOR } from './basicFoods';
import {
  amountOptions,
  classifyFood,
  energyShares,
  foodFits,
  isUsableRecipe,
  mealsForFood,
  mealsForRecipe,
  RECIPE_PORTIONS,
  recipeFits,
} from './classify';
import { planTotals } from './plan';
import { solve, type Variable } from './solver';
import { slotsFor, splitTargets } from './split';
import {
  type DietPlan,
  type DietPrefs,
  type FoodCandidate,
  type FoodRole,
  type ItemRole,
  type Origin,
  type PlanItem,
  type PlanMeal,
  type RecipeCandidate,
  SLOT_MEAL,
  type SlotKey,
} from './types';

export const ADULT_AGE = 18;

/** En menores no se propone déficit ni superávit: solo mantenimiento. */
export const resolveGoal = (profile: UserProfile, prefs: Pick<DietPrefs, 'goal'>): Goal =>
  profile.age < ADULT_AGE ? 'maintain' : (prefs.goal ?? profile.goal);

export const dietTargets = (profile: UserProfile, prefs: Pick<DietPrefs, 'goal'>): MacroTargets =>
  buildNutritionPlan({ ...profile, goal: resolveGoal(profile, prefs) }).targets;

// --- Candidatos

export interface CatalogInput {
  /** Alimentos guardados en el dispositivo. */
  foods: readonly { food: StoredFood; used: boolean }[];
  recipes: readonly { recipe: Recipe; pinned: boolean }[];
  /** Comidas en las que se ha registrado cada alimento o receta, por id. */
  usage: Readonly<Record<string, readonly MealType[]>>;
}

export interface Catalog {
  foods: FoodCandidate[];
  recipes: RecipeCandidate[];
}

export function buildCatalog({ foods, recipes, usage }: CatalogInput): Catalog {
  const stored = new Map(foods.map((f) => [f.food.id, f]));
  const basics = BASIC_FOODS.map((c): FoodCandidate => {
    const own = stored.get(c.food.id);
    const origin: Origin = own?.food.isFavorite ? 'favorite' : own?.used ? 'used' : 'basic';
    return { ...c, origin, food: { ...c.food, isFavorite: own?.food.isFavorite ?? false } };
  });
  const others = foods.flatMap(({ food, used }): FoodCandidate[] => {
    if (isBasicId(food.id) || food.id.startsWith('custom:demo-')) return [];
    const origin: Origin = food.source === 'custom' ? 'own' : food.isFavorite ? 'favorite' : used ? 'used' : 'cached';
    const usedIn = usage[food.id] ?? [];
    const role = classifyFood(food, origin, usedIn);
    return role ? [{ food, origin, role, meals: mealsForFood(food, role, usedIn) }] : [];
  });
  return {
    // Orden fijo: el resultado no depende del orden en que los devuelva la base de datos.
    foods: [...basics, ...others].sort((a, b) => a.food.id.localeCompare(b.food.id)),
    recipes: recipes
      .filter((r) => isUsableRecipe(r.recipe))
      .map((r) => ({ ...r, meals: mealsForRecipe(r.recipe, usage[r.recipe.id]) }))
      .sort((a, b) => a.recipe.id.localeCompare(b.recipe.id)),
  };
}

// --- Puntuación

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ORIGIN_BONUS: Record<Origin, number> = { own: 1, favorite: 1, used: 0.6, basic: 0.2, cached: 0 };

/** Cuánto encaja un alimento con la fase (0–1), más una preferencia por lo que el usuario ya come. */
export function scoreFood({ food, role, origin }: FoodCandidate, goal: Goal): number {
  const { kcal, proteinG, fiberG = 0 } = food.per100g;
  const fiber = clamp(((fiberG / kcal) * 100) / 4);
  const light = clamp((400 - kcal) / 330);
  const fit = (): number => {
    switch (role) {
      case 'protein': {
        const lean = clamp((energyShares(food).protein - 0.35) / 0.55);
        // Comida antes que polvo: el suplemento queda para cuando hace falta.
        const powder = proteinG >= 60 ? (goal === 'bulk' ? 0.15 : 0.4) : 0;
        return { cut: lean, maintain: 0.5 + 0.3 * lean, bulk: 0.6 + 0.1 * lean }[goal] - powder;
      }
      case 'carb':
        return { cut: 0.6 * fiber + 0.4 * light, maintain: 0.3 + 0.4 * fiber, bulk: 0.3 + 0.3 * fiber + 0.4 * (1 - light) }[goal];
      case 'veg':
        return 0.5 + 0.3 * fiber;
      case 'fruit':
        return { cut: clamp((100 - kcal) / 70), maintain: 0.5, bulk: clamp(kcal / 100) }[goal];
      case 'fat':
        return 0.5;
    }
  };
  return fit() + ORIGIN_BONUS[origin] + (EVERYDAY.has(food.id) ? 0.3 : 0);
}

/** Una receta se propone sola si su perfil de macros va con la fase. */
export function recipeSuits(recipe: Recipe, goal: Goal): boolean {
  const n = recipePerServing(recipe);
  const protein = (n.proteinG * 4) / n.kcal;
  const fat = (n.fatG * 9) / n.kcal;
  return { cut: protein >= 0.3 && fat <= 0.35, maintain: protein >= 0.18 && fat <= 0.4, bulk: fat <= 0.35 }[goal];
}

// --- Composición

const TEMPLATE: Record<MealType, readonly FoodRole[]> = {
  breakfast: ['protein', 'carb', 'fruit', 'fat'],
  lunch: ['protein', 'carb', 'veg', 'fat'],
  snack: ['protein', 'fruit', 'fat'],
  dinner: ['protein', 'carb', 'veg', 'fat'],
};
/** Orden en el plato, también cuando hay un segundo alimento del mismo papel. */
const ORDER: readonly ItemRole[] = ['recipe', 'protein', 'carb', 'veg', 'fruit', 'fat'];
const VEG_GRAMS: Record<Goal, number> = { cut: 250, maintain: 200, bulk: 150 };
/** Recetas no fijadas que puede haber en un día. */
const AUTO_RECIPES: Record<Goal, number> = { cut: 1, maintain: 1, bulk: 2 };

/** «Otra propuesta» recorre los mejores de cada papel a ritmos distintos para combinar más. */
const TOP = 5;
const STRIDE: Record<FoodRole, number> = { protein: 1, carb: 2, veg: 3, fruit: 1, fat: 2 };

interface Draft {
  item: PlanItem;
  options: readonly number[];
  typical: number;
}

export interface DietPlanInput {
  targets: MacroTargets;
  goal: Goal;
  prefs: DietPrefs;
  catalog: Catalog;
  /** Plan anterior: sus comidas fijadas se conservan. */
  previous?: DietPlan | null;
}

export interface DietPlanResult {
  plan: DietPlan;
  /** Comidas que estaban fijadas pero ya no cumplen los filtros: se han vuelto a proponer. */
  released: SlotKey[];
  /** Presets fijos que no cumplen los filtros o no caben. */
  skipped: Recipe[];
}

const clash = (a: string, b: string) => a === b || CLASHES.some((pair) => pair.includes(a) && pair.includes(b));

const itemFits = (i: PlanItem, exclusions: DietPrefs['exclusions']) =>
  i.kind === 'food' ? foodFits(i.food, exclusions) : recipeFits(i.recipe, exclusions);

export function buildDietPlan({ targets, goal, prefs, catalog, previous }: DietPlanInput): DietPlanResult {
  const { exclusions, mealsPerDay, variant } = prefs;
  const slots = slotsFor(mealsPerDay);

  const wasPinned = (previous?.meals ?? []).filter((m) => m.pinned && m.items.length > 0 && slots.includes(m.slot));
  const kept = wasPinned.filter((m) => m.items.every((i) => itemFits(i, exclusions)));
  const released = wasPinned.filter((m) => !kept.includes(m)).map((m) => m.slot);
  const open = slots.filter((s) => !kept.some((m) => m.slot === s));

  // Lo que queda del día una vez descontado lo fijado.
  const used = planTotals({ meals: kept });
  const rest: MacroTargets = {
    kcal: Math.max(0, targets.kcal - used.kcal),
    proteinG: Math.max(0, Math.round(targets.proteinG - used.proteinG)),
    carbsG: Math.max(0, Math.round(targets.carbsG - used.carbsG)),
    fatG: Math.max(0, Math.round(targets.fatG - used.fatG)),
  };
  const slotTargets = splitTargets(rest, mealsPerDay, open);

  const taken = new Set(kept.flatMap((m) => m.items.map((i) => (i.kind === 'food' ? i.food.id : i.recipe.id))));
  const foods = catalog.foods.filter((c) => {
    const substitute = c.origin === 'basic' ? SUBSTITUTE_FOR[c.food.id] : undefined;
    return foodFits(c.food, exclusions) && (!substitute || exclusions.includes(substitute));
  });
  const { recipeBySlot, skipped } = placeRecipes({ catalog, open, slotTargets, goal, prefs, taken });

  const choose = (role: FoodRole, meal: MealType, avoid: readonly string[]): FoodCandidate | undefined => {
    const pool = foods
      .filter((c) => c.role === role && c.meals.includes(meal) && !avoid.some((id) => clash(id, c.food.id)))
      .map((c) => ({ c, score: scoreFood(c, goal) }))
      .sort((a, b) => b.score - a.score || a.c.food.id.localeCompare(b.c.food.id))
      .map(({ c }) => c);
    const fresh = pool.filter((c) => !taken.has(c.food.id));
    const list = (fresh.length > 0 ? fresh : pool).slice(0, TOP);
    const chosen = list[(variant * STRIDE[role]) % Math.max(1, list.length)];
    if (chosen) taken.add(chosen.food.id);
    return chosen;
  };

  const drafts = slotTargets.map(({ slot, targets: t }) =>
    compose({ meal: SLOT_MEAL[slot], targets: t, goal, recipe: recipeBySlot.get(slot), choose }),
  );

  const flat = drafts.flatMap((list, meal) => list.map((d) => ({ ...d, meal })));
  const amounts = solve({
    variables: flat.map(({ item, options, typical, meal }): Variable => ({ options, typical, meal, per1: perUnit(item) })),
    mealTargets: slotTargets.map((s) => s.targets),
    dayTarget: rest,
    goal,
  });

  const built = new Map<SlotKey, PlanMeal>(kept.map((m) => [m.slot, m]));
  slotTargets.forEach(({ slot }, meal) => {
    const items = flat.flatMap((d, i): PlanItem[] => {
      if (d.meal !== meal || amounts[i] <= 0) return [];
      return [d.item.kind === 'food' ? { ...d.item, grams: amounts[i] } : { ...d.item, portions: amounts[i] }];
    });
    items.sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
    built.set(slot, { slot, pinned: false, items });
  });
  return { plan: { meals: slots.map((s) => built.get(s)!) }, released, skipped };
}

function perUnit(item: PlanItem) {
  const [n, by] = item.kind === 'food' ? [item.food.per100g, 100] : [recipePerServing(item.recipe), 1];
  return { kcal: n.kcal / by, proteinG: n.proteinG / by, carbsG: n.carbsG / by, fatG: n.fatG / by };
}

/** Coloca las recetas: primero las fijas del usuario y luego, si va con la fase, alguna más. */
function placeRecipes(input: {
  catalog: Catalog;
  open: readonly SlotKey[];
  slotTargets: ReturnType<typeof splitTargets>;
  goal: Goal;
  prefs: DietPrefs;
  taken: ReadonlySet<string>;
}) {
  const { catalog, open, slotTargets, goal, prefs, taken } = input;
  const recipeBySlot = new Map<SlotKey, Recipe>();
  const skipped: Recipe[] = [];
  const kcalOf = (slot: SlotKey) => slotTargets.find((s) => s.slot === slot)?.targets.kcal ?? 0;
  const free = (c: RecipeCandidate, anyMeal: boolean) =>
    open.find(
      (s) =>
        !recipeBySlot.has(s) &&
        (anyMeal || c.meals.includes(SLOT_MEAL[s])) &&
        recipePerServing(c.recipe).kcal * RECIPE_PORTIONS[0] <= kcalOf(s) * 1.1,
    );

  for (const c of catalog.recipes.filter((r) => r.pinned && !taken.has(r.recipe.id))) {
    const slot = recipeFits(c.recipe, prefs.exclusions) ? (free(c, false) ?? free(c, true)) : undefined;
    if (slot) recipeBySlot.set(slot, c.recipe);
    else skipped.push(c.recipe);
  }

  // En propuestas alternas se deja sitio a alimentos sueltos, para que haya variedad real.
  if (prefs.variant % 2 === 0) {
    const auto = catalog.recipes.filter(
      (r) => !r.pinned && !taken.has(r.recipe.id) && recipeFits(r.recipe, prefs.exclusions) && recipeSuits(r.recipe, goal),
    );
    const offset = auto.length > 0 ? (prefs.variant / 2) % auto.length : 0;
    let left = AUTO_RECIPES[goal];
    for (const c of [...auto.slice(offset), ...auto.slice(0, offset)]) {
      const slot = left > 0 ? free(c, false) : undefined;
      if (!slot) continue;
      recipeBySlot.set(slot, c.recipe);
      left -= 1;
    }
  }
  return { recipeBySlot, skipped };
}

function compose(input: {
  meal: MealType;
  targets: MacroTargets;
  goal: Goal;
  recipe?: Recipe;
  choose: (role: FoodRole, meal: MealType, avoid: readonly string[]) => FoodCandidate | undefined;
}): Draft[] {
  const { meal, targets, goal, recipe, choose } = input;
  const drafts: Draft[] = [];
  const ids: string[] = [];
  const add = (role: FoodRole, optional: boolean): FoodCandidate | undefined => {
    const c = choose(role, meal, ids);
    if (!c) return undefined;
    ids.push(c.food.id);
    const all = amountOptions(c.food, role);
    const options = role === 'veg' ? [VEG_GRAMS[goal]] : optional ? [0, ...all] : all;
    drafts.push({
      item: { kind: 'food', role, food: c.food, grams: 0 },
      options,
      typical: all[Math.floor((all.length - 1) / 3)],
    });
    return c;
  };
  /** Lo máximo que pueden aportar los elementos ya elegidos. */
  const capacity = (macro: 'proteinG' | 'carbsG') =>
    drafts.reduce((a, d) => a + perUnit(d.item)[macro] * d.options[d.options.length - 1], 0);

  const roles = goal === 'bulk' && meal === 'snack' ? [...TEMPLATE.snack, 'carb' as const] : TEMPLATE[meal];
  if (recipe) {
    // Media ración solo si la entera no cabe en esta comida.
    const one = recipePerServing(recipe);
    const whole = (['kcal', 'proteinG', 'carbsG', 'fatG'] as const).every((k) => one[k] <= targets[k] * 1.1);
    const options = whole ? RECIPE_PORTIONS.filter((p) => p >= 1) : RECIPE_PORTIONS;
    drafts.push({ item: { kind: 'recipe', role: 'recipe', recipe, portions: 0 }, options, typical: 1 });
    // El resto acompaña a la receta y solo entra si hace falta.
    for (const role of roles) add(role, role !== 'veg');
  } else {
    for (const role of roles) add(role, role === 'carb' || role === 'fat' || (role === 'fruit' && meal === 'snack'));
  }

  // Objetivos altos: un segundo alimento antes que una ración desmesurada del primero.
  for (let i = 0; i < 2 && capacity('proteinG') < targets.proteinG * 1.05; i++) if (!add('protein', true)) break;
  for (let i = 0; i < 2 && capacity('carbsG') < targets.carbsG * 1.05; i++) if (!add('carb', true)) break;
  return drafts;
}

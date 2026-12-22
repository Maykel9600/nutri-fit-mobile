/** Consultas sobre un plan ya hecho: nutrientes, explicación, sustitución y paso al diario. */
import { buildMealEntry, sumNutrients } from '@/domain/diary/diary';
import type { MealEntry, MealType } from '@/domain/diary/types';
import { baseUnitOf, nutrientsForGrams, type PortionNutrients } from '@/domain/foods/portion';
import type { AmountUnit } from '@/domain/foods/types';
import { msg, type Msg } from '@/domain/message';
import type { Goal, MacroTargets } from '@/domain/nutrition/types';
import { buildRecipeEntry, buildSnapshot, recipePerServing, snapshotTotals } from '@/domain/recipes/recipes';

import { SUBSTITUTE_FOR } from './basicFoods';
import { amountOptions, energyShares, foodFits, isCountable, recipeFits, RECIPE_PORTIONS } from './classify';
import type { DietPlan, DietPrefs, FoodCandidate, PlanItem, PlanMeal, RecipeCandidate } from './types';

export const itemId = (i: PlanItem) => (i.kind === 'food' ? i.food.id : i.recipe.id);

export const itemNutrients = (i: PlanItem): PortionNutrients =>
  i.kind === 'food' ? nutrientsForGrams(i.food.per100g, i.grams) : snapshotTotals(buildSnapshot(i.recipe, i.portions));

export const mealTotals = (m: Pick<PlanMeal, 'items'>) => sumNutrients(m.items.map(itemNutrients));
export const planTotals = (p: DietPlan) => sumNutrients(p.meals.flatMap((m) => m.items.map(itemNutrients)));

/** Cantidad como la diría una persona: «2 unidades», «1 ración» o «150 g». */
export function itemAmount(i: PlanItem): { amount: number; unit: AmountUnit } {
  if (i.kind === 'recipe') return { amount: i.portions, unit: 'serving' };
  if (isCountable(i.food)) return { amount: Math.round((i.grams / i.food.servingG!) * 100) / 100, unit: i.food.servingUnit! };
  return { amount: i.grams, unit: baseUnitOf(i.food) };
}

/** Devuelve el elemento con otra cantidad, en la misma unidad que da `itemAmount`. */
export function withAmount(i: PlanItem, amount: number): PlanItem {
  if (i.kind === 'recipe') return { ...i, portions: amount };
  return { ...i, grams: isCountable(i.food) ? Math.round(amount * i.food.servingG! * 10) / 10 : amount };
}

/** El plan se aleja del objetivo: filtros muy estrechos o un perfil que cambió después. */
export function isOffTarget(totals: PortionNutrients, targets: MacroTargets): boolean {
  const off = (n: number, t: number, tolerance: number) => Math.abs(n - t) > Math.max(5, t * tolerance);
  return (
    off(totals.kcal, targets.kcal, 0.08) || totals.proteinG < targets.proteinG * 0.88 || totals.fatG > targets.fatG * 1.25 + 5
  );
}

/** Por qué está en el plan: su papel y, si destaca, hasta dos rasgos comprobables en sus valores. */
export function explainItem(item: PlanItem, goal: Goal): Msg[] {
  const role = msg(`diet.role.${item.role}`);
  if (item.kind === 'recipe') {
    const n = itemNutrients(item);
    return n.kcal > 0 && (n.proteinG * 4) / n.kcal >= 0.25 ? [role, msg('diet.why.protein', { n: n.proteinG })] : [role];
  }
  const { per100g } = item.food;
  const n = itemNutrients(item);
  const fiber = ((per100g.fiberG ?? 0) * item.grams) / 100;
  const share = energyShares(item.food);
  const lean = item.role === 'protein' && share.protein >= 0.6 && msg('diet.why.lean');
  const protein = item.role === 'protein' && msg('diet.why.protein', { n: n.proteinG });
  const filling = fiber >= 4 && msg('diet.why.fiber', { n: Math.round(fiber) });
  const light = per100g.kcal <= 100 && item.role !== 'protein' && msg('diet.why.light');
  const dense = per100g.kcal >= 200 && item.role === 'carb' && msg('diet.why.dense');
  const lowFat = item.role === 'carb' && share.fat <= 0.1 && msg('diet.why.lowFat');
  const byGoal = {
    cut: [lean, protein, filling, light],
    maintain: [protein, filling, lowFat],
    bulk: [protein, dense, lowFat, filling],
  }[goal];
  return [role, ...byGoal.filter((m): m is Msg => !!m).slice(0, 2)];
}

export interface Swap {
  item: PlanItem;
  nutrients: PortionNutrients;
  /** Diferencia frente al original. */
  delta: PortionNutrients;
}

const closest = (options: readonly number[], value: number) =>
  options.reduce((best, o) => (Math.abs(o - value) < Math.abs(best - value) ? o : best));

/**
 * Equivalentes de un elemento: mismo papel y cantidad ajustada para igualar la proteína (si es una
 * fuente proteica) o las kcal (el resto). Primero los que encajan en esa comida (`meal`) y, dentro de
 * cada grupo, por parecido de macros.
 */
export function findSwaps(
  item: PlanItem,
  input: {
    foods: readonly FoodCandidate[];
    recipes: readonly RecipeCandidate[];
    exclusions: DietPrefs['exclusions'];
    /** Lo que ya hay en esa comida no se ofrece otra vez. */
    exclude: readonly string[];
    meal?: MealType;
    limit?: number;
  },
): Swap[] {
  const original = itemNutrients(item);
  const skip = new Set([...input.exclude, itemId(item)]);

  const { meal } = input;
  const fits = new Set(
    [
      ...input.foods.map((c) => ({ id: c.food.id, meals: c.meals })),
      ...input.recipes.map((c) => ({ id: c.recipe.id, meals: c.meals })),
    ]
      .filter((c) => !meal || c.meals.includes(meal))
      .map((c) => c.id),
  );
  // El pan sin gluten o el tofu van al final para quien no ha pedido ese filtro.
  const unasked = (id: string) => SUBSTITUTE_FOR[id] !== undefined && !input.exclusions.includes(SUBSTITUTE_FOR[id]);
  const misfit = ({ item: i }: Swap) => (fits.has(itemId(i)) ? 0 : 1) + (unasked(itemId(i)) ? 2 : 0);

  const candidates: PlanItem[] =
    item.kind === 'recipe'
      ? input.recipes
          .filter((c) => !skip.has(c.recipe.id) && recipeFits(c.recipe, input.exclusions))
          .map(({ recipe }) => {
            const portions = closest(RECIPE_PORTIONS, original.kcal / Math.max(1, recipePerServing(recipe).kcal));
            return { kind: 'recipe', role: 'recipe', recipe, portions };
          })
      : input.foods
          .filter((c) => c.role === item.role && !skip.has(c.food.id) && foodFits(c.food, input.exclusions))
          .map(({ food, role }) => {
            const per = food.per100g;
            const wanted =
              role === 'protein' ? (original.proteinG / per.proteinG) * 100 : (original.kcal / per.kcal) * 100;
            return { kind: 'food', role, food, grams: closest(amountOptions(food, role), wanted) };
          });

  const distance = (d: PortionNutrients) =>
    Math.abs(d.kcal) + Math.abs(d.proteinG) * 4 + Math.abs(d.carbsG) * 4 + Math.abs(d.fatG) * 9;

  return candidates
    .map((candidate) => {
      const n = itemNutrients(candidate);
      const delta = {
        kcal: n.kcal - original.kcal,
        proteinG: Math.round((n.proteinG - original.proteinG) * 10) / 10,
        carbsG: Math.round((n.carbsG - original.carbsG) * 10) / 10,
        fatG: Math.round((n.fatG - original.fatG) * 10) / 10,
      };
      return { item: candidate, nutrients: n, delta };
    })
    .sort(
      (a, b) =>
        misfit(a) - misfit(b) ||
        distance(a.delta) - distance(b.delta) ||
        itemId(a.item).localeCompare(itemId(b.item)),
    )
    .slice(0, input.limit ?? 12);
}

/** Pasa elementos del plan a entradas del diario, con las mismas copias que un registro manual. */
export function planEntries(
  groups: readonly { meal: MealType; items: readonly PlanItem[] }[],
  target: { date: string; now: Date; newId: () => string },
): MealEntry[] {
  return groups
    .flatMap(({ meal, items }) => items.map((item) => ({ meal, item })))
    .filter(({ item }) => (item.kind === 'food' ? item.grams : item.portions) > 0)
    .map(({ meal, item }, index) => {
      const common = {
        id: target.newId(),
        meal,
        date: target.date,
        // Un milisegundo por entrada: el diario las muestra en el orden del plan.
        createdAt: new Date(target.now.getTime() + index).toISOString(),
      };
      return item.kind === 'recipe'
        ? buildRecipeEntry({ ...common, recipeId: item.recipe.id, snapshot: buildSnapshot(item.recipe, item.portions) })
        : buildMealEntry({ ...common, food: item.food, grams: item.grams, ...itemAmount(item) });
    });
}

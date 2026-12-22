import { describe, expect, it } from '@jest/globals';

import type { StoredFood } from '@/domain/foods/types';
import type { Goal, UserProfile } from '@/domain/nutrition/types';
import type { Recipe } from '@/domain/recipes/recipes';
import { en } from '@/i18n/en';
import { es } from '@/i18n/es';

import { BASIC_ENGLISH, BASIC_FOODS, BASIC_PREFIX, CLASHES, EVERYDAY, SUBSTITUTE_FOR } from './basicFoods';
import { amountOptions, classifyFood, foodFits, isConsistent, mealsForRecipe, recipeFits } from './classify';
import { buildCatalog, buildDietPlan, type CatalogInput, dietTargets, resolveGoal } from './engine';
import { isOffTarget, itemId, mealTotals, planTotals } from './plan';
import { apportion, slotsFor, splitTargets } from './split';
import { DEFAULT_PREFS, type DietPlan, type DietPrefs, EXCLUSIONS, MEALS_PER_DAY } from './types';

const PROFILE: UserProfile = { sex: 'male', age: 30, heightCm: 178, weightKg: 80, activityLevel: 'moderate', goal: 'cut' };
const GOALS: readonly Goal[] = ['cut', 'maintain', 'bulk'];
const EMPTY: CatalogInput = { foods: [], recipes: [], usage: {} };

const food = (id: string, per100g: StoredFood['per100g'], extra: Partial<StoredFood> = {}): StoredFood => ({
  id,
  source: 'custom',
  sourceId: id.split(':')[1],
  name: id,
  per100g,
  isFavorite: false,
  ...extra,
});
const SUITABLE = { glutenFree: true, lactoseFree: true, vegetarian: true };
const whey = food('custom:u-whey', { kcal: 390, proteinG: 80, carbsG: 7, fatG: 5 }, { servingG: 30, servingUnit: 'scoop' });
const milk = food('off:milk', { kcal: 46, proteinG: 3.2, carbsG: 4.8, fatG: 1.6 }, { source: 'off', baseUnit: 'ml' });
const shake: Recipe = {
  id: 'r-shake',
  name: 'Batido',
  servings: 1,
  updatedAt: '',
  ingredients: [
    { id: 'i1', food: whey, grams: 30, amount: 1, unit: 'scoop' },
    { id: 'i2', food: milk, grams: 300, amount: 300, unit: 'ml' },
  ],
};

function run(prefs: Partial<DietPrefs> = {}, input: CatalogInput = EMPTY, extra: { profile?: UserProfile; previous?: DietPlan } = {}) {
  const profile = extra.profile ?? PROFILE;
  const full = { ...DEFAULT_PREFS, ...prefs };
  const targets = dietTargets(profile, full);
  const goal = resolveGoal(profile, full);
  return { targets, ...buildDietPlan({ targets, goal, prefs: full, catalog: buildCatalog(input), previous: extra.previous }) };
}
const ids = (p: DietPlan) => p.meals.map((m) => m.items.map(itemId));

describe('reparto', () => {
  it('suma exactamente el objetivo, con 3, 4 y 5 comidas', () => {
    const total = { kcal: 2173, proteinG: 177, carbsG: 229, fatG: 61 };
    for (const n of MEALS_PER_DAY) {
      const split = splitTargets(total, n);
      expect(split.map((s) => s.slot)).toEqual(slotsFor(n));
      for (const k of ['kcal', 'proteinG', 'carbsG', 'fatG'] as const) {
        expect([n, k, split.reduce((a, s) => a + s.targets[k], 0)]).toEqual([n, k, total[k]]);
      }
    }
  });
  it('si solo quedan algunas comidas, cubren entre ellas todo lo que falta', () => {
    const split = splitTargets({ kcal: 1000, proteinG: 80, carbsG: 100, fatG: 31 }, 4, ['lunch', 'dinner']);
    expect(split.map((s) => s.slot)).toEqual(['lunch', 'dinner']);
    expect(split.reduce((a, s) => a + s.targets.kcal, 0)).toBe(1000);
  });
  it('apportion resiste pesos a cero y listas vacías', () => {
    expect(apportion(7, [0, 0])).toEqual([4, 3]);
    expect(apportion(0, [1, 2])).toEqual([0, 0]);
    expect(apportion(5, [])).toEqual([]);
  });
});

describe('alimentos básicos', () => {
  it('tienen ids únicos, valores coherentes y nombre en los dos diccionarios', () => {
    expect(new Set(BASIC_FOODS.map((c) => c.food.id)).size).toBe(BASIC_FOODS.length);
    for (const { food: f } of BASIC_FOODS) {
      const key = f.id.replace(BASIC_PREFIX, 'basic.') as keyof typeof es;
      expect([f.id, isConsistent(f)]).toEqual([f.id, true]);
      expect([f.id, es[key], en[key]]).toEqual([f.id, f.name, BASIC_ENGLISH[f.id]]);
    }
  });
  it('las listas auxiliares apuntan a alimentos que existen', () => {
    const known = new Set(BASIC_FOODS.map((c) => c.food.id));
    const used = [...EVERYDAY, ...Object.keys(SUBSTITUTE_FOR), ...CLASHES.flat()];
    expect(used.filter((id) => !known.has(id))).toEqual([]);
  });
});

describe('clasificación por macros', () => {
  const role = (kcal: number, proteinG: number, carbsG: number, fatG: number, fiberG?: number, origin: 'own' | 'used' = 'used') =>
    classifyFood(food('off:x', { kcal, proteinG, carbsG, fatG, fiberG }), origin);
  it('reconoce los papeles claros', () => {
    expect(role(110, 23, 0, 1.5)).toBe('protein');
    expect(role(155, 12.6, 1.1, 10.6)).toBe('protein'); // huevo
    expect(role(350, 7, 77, 1, 1.5)).toBe('carb');
    expect(role(884, 0, 0, 100)).toBe('fat');
    expect(role(52, 0.3, 13.8, 0.2, 2.4)).toBe('fruit');
    expect(role(20, 1.2, 3, 0.2, 1.5)).toBe('veg');
  });
  it('no propone refrescos, bollería, alcohol ni datos erróneos', () => {
    expect(role(42, 0, 10.6, 0)).toBeNull();
    expect(role(480, 6, 60, 24, 2)).toBeNull();
    expect(role(230, 0, 0, 0)).toBeNull();
    expect(role(100, 50, 50, 50)).toBeNull();
  });
  it('un alimento propio sin fibra anotada sigue contando', () => {
    expect(role(130, 2.7, 28, 0.3, undefined, 'own')).toBe('carb');
    expect(role(130, 2.7, 28, 0.3, undefined, 'used')).toBeNull();
  });
  it('patata o plátano: decide en qué comida se registra', () => {
    const potato = food('off:p', { kcal: 87, proteinG: 1.9, carbsG: 20.1, fatG: 0.1, fiberG: 1.8 });
    expect(classifyFood(potato, 'used', ['dinner'])).toBe('carb');
    expect(classifyFood(potato, 'used', ['breakfast'])).toBe('fruit');
  });
  it('lo que se cuenta va en unidades enteras', () => {
    const egg = BASIC_FOODS.find((c) => c.food.id.endsWith('eggs'))!;
    expect(amountOptions(egg.food, 'protein')).toEqual([100, 150]);
  });
  it('un batido va a desayuno o merienda', () => {
    expect(mealsForRecipe(shake)).toEqual(['breakfast', 'snack']);
    expect(mealsForRecipe(shake, ['dinner'])).toEqual(['dinner']);
  });
});

describe('plan', () => {
  it('se ajusta al objetivo en todas las fases, comidas, filtros y tamaños', () => {
    const bad: string[] = [];
    for (const weightKg of [48, 65, 80, 105]) {
      for (const goal of GOALS) {
        for (const mealsPerDay of MEALS_PER_DAY) {
          for (const exclusions of [[], ['vegetarian'], ['glutenFree', 'lactoseFree'], EXCLUSIONS] as const) {
            for (const variant of [0, 1, 4]) {
              const sex = weightKg < 60 ? 'female' : 'male';
              const { plan, targets } = run({ goal, mealsPerDay, exclusions, variant }, EMPTY, { profile: { ...PROFILE, weightKg, sex } });
              const complete = plan.meals.length === mealsPerDay && plan.meals.every((m) => m.items.length >= 2);
              if (!complete || isOffTarget(planTotals(plan), targets)) bad.push([weightKg, goal, mealsPerDay, exclusions, variant].join('/'));
            }
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('tampoco sobra mucha proteína', () => {
    for (const goal of GOALS) {
      for (let variant = 0; variant < 10; variant++) {
        const { plan, targets } = run({ goal, variant });
        expect(planTotals(plan).proteinG).toBeLessThanOrEqual(targets.proteinG * 1.12);
      }
    }
  });

  it('en volumen la grasa no se dispara', () => {
    for (let variant = 0; variant < 10; variant++) {
      const { plan, targets } = run({ goal: 'bulk', variant });
      expect(planTotals(plan).fatG).toBeLessThanOrEqual(targets.fatG * 1.08);
    }
  });

  it('definición: más proteína por caloría, más verdura y menos densidad calórica que volumen', () => {
    const stats = (goal: Goal) => {
      const { plan } = run({ goal });
      const items = plan.meals.flatMap((m) => m.items.flatMap((i) => (i.kind === 'food' ? [i] : [])));
      const t = planTotals(plan);
      return {
        protein: t.proteinG / t.kcal,
        veg: items.filter((i) => i.role === 'veg').reduce((a, i) => a + i.grams, 0),
        density: t.kcal / items.reduce((a, i) => a + i.grams, 0),
      };
    };
    const [cut, bulk] = [stats('cut'), stats('bulk')];
    expect(cut.protein).toBeGreaterThan(bulk.protein);
    expect(cut.veg).toBeGreaterThan(bulk.veg);
    expect(cut.density).toBeLessThan(bulk.density);
  });

  it('es determinista y no depende del orden del catálogo', () => {
    const foods = [whey, milk].map((f) => ({ food: f, used: true }));
    const a = run({}, { ...EMPTY, foods });
    const b = run({}, { ...EMPTY, foods: [...foods].reverse() });
    expect(b).toEqual(a);
  });

  it('«Otra propuesta» cambia el menú y no repite platos dentro del día si puede evitarlo', () => {
    const plans = [0, 1, 2, 3].map((variant) => ids(run({ variant }).plan));
    expect(new Set(plans.map((p) => JSON.stringify(p))).size).toBe(4);
    const mains = plans[0].flat();
    expect(new Set(mains).size).toBe(mains.length);
  });

  it('no junta alimentos que chocan ni propone sustitutos sin su filtro', () => {
    for (const goal of GOALS) {
      for (let variant = 0; variant < 10; variant++) {
        for (const meal of ids(run({ goal, variant }).plan)) {
          expect(CLASHES.filter((pair) => pair.every((id) => meal.includes(id)))).toEqual([]);
          expect(meal.filter((id) => SUBSTITUTE_FOR[id])).toEqual([]);
        }
      }
    }
  });
});

describe('filtros', () => {
  it('solo entra lo que CONSTA como apto', () => {
    expect(foodFits({}, [])).toBe(true);
    expect(foodFits({}, ['glutenFree'])).toBe(false);
    expect(foodFits({ diet: { glutenFree: false } }, ['glutenFree'])).toBe(false);
    expect(foodFits({ diet: { glutenFree: true } }, ['glutenFree'])).toBe(true);
    expect(recipeFits(shake, ['vegetarian'])).toBe(false);
  });
  it('se cumplen en todos los elementos de todos los planes', () => {
    const unknown = food('custom:u-pan', { kcal: 130, proteinG: 4, carbsG: 27, fatG: 0.5 }, { isFavorite: true });
    const input: CatalogInput = { ...EMPTY, foods: [{ food: unknown, used: true }], recipes: [{ recipe: shake, pinned: false }] };
    for (const e of EXCLUSIONS) {
      for (let variant = 0; variant < 6; variant++) {
        const { plan } = run({ exclusions: [e], variant, goal: 'bulk' }, input);
        for (const i of plan.meals.flatMap((m) => m.items)) {
          expect([itemId(i), i.kind === 'food' ? foodFits(i.food, [e]) : recipeFits(i.recipe, [e])]).toEqual([itemId(i), true]);
        }
      }
    }
  });
});

describe('alimentos y recetas del usuario', () => {
  const rice = food('custom:u-arroz', { kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3 }, { diet: SUITABLE });

  it('los propios van por delante de los básicos', () => {
    const { plan } = run({}, { ...EMPTY, foods: [{ food: rice, used: false }] });
    expect(ids(plan).flat()).toContain(rice.id);
  });
  it('los de ejemplo no se proponen', () => {
    const demo = { ...rice, id: 'custom:demo-arroz' };
    expect(buildCatalog({ ...EMPTY, foods: [{ food: demo, used: true }] }).foods.map((c) => c.food.id)).not.toContain(demo.id);
  });
  it('en volumen se cuela el batido; una receta fija entra siempre', () => {
    const recipes = [{ recipe: shake, pinned: false }];
    expect(ids(run({ goal: 'bulk' }, { ...EMPTY, recipes }).plan).flat()).toContain(shake.id);
    for (let variant = 0; variant < 5; variant++) {
      const { plan, targets, skipped } = run({ variant }, { ...EMPTY, recipes: [{ recipe: shake, pinned: true }] });
      expect(ids(plan).flat().filter((id) => id === shake.id)).toHaveLength(1);
      expect(skipped).toEqual([]);
      expect(isOffTarget(planTotals(plan), targets)).toBe(false);
    }
  });
  it('una receta fija que cabe entera no se propone a medias', () => {
    const scoop: Recipe = { ...shake, ingredients: [shake.ingredients[0]] };
    for (const goal of GOALS) {
      for (const mealsPerDay of MEALS_PER_DAY) {
        for (let variant = 0; variant < 4; variant++) {
          const { plan, targets } = run({ goal, mealsPerDay, variant }, { ...EMPTY, recipes: [{ recipe: scoop, pinned: true }] });
          const item = plan.meals.flatMap((m) => m.items).find((i) => i.kind === 'recipe');
          expect(item?.kind === 'recipe' && item.portions).toBeGreaterThanOrEqual(1);
          expect(isOffTarget(planTotals(plan), targets)).toBe(false);
        }
      }
    }
  });
  it('avisa si una receta fija no cumple los filtros', () => {
    const { plan, skipped } = run({ exclusions: ['glutenFree'] }, { ...EMPTY, recipes: [{ recipe: shake, pinned: true }] });
    expect(skipped.map((r) => r.id)).toEqual([shake.id]);
    expect(ids(plan).flat()).not.toContain(shake.id);
  });
});

describe('comidas fijadas', () => {
  const pin = (plan: DietPlan, slot: string): DietPlan => ({
    meals: plan.meals.map((m) => ({ ...m, pinned: m.slot === slot })),
  });

  it('no cambian al recalcular y el resto del día se cuadra a su alrededor', () => {
    const previous = pin(run().plan, 'lunch');
    const { plan, targets } = run({ variant: 3 }, EMPTY, { previous });
    expect(plan.meals[1]).toEqual(previous.meals[1]);
    expect(ids(plan)[0]).not.toEqual(ids(previous)[0]);
    expect(isOffTarget(planTotals(plan), targets)).toBe(false);
  });
  it('se sueltan si dejan de cumplir un filtro, y se dice cuál', () => {
    const previous = pin(run().plan, 'lunch');
    const { plan, released } = run({ exclusions: ['vegetarian'] }, EMPTY, { previous });
    expect(released).toEqual(['lunch']);
    expect(plan.meals[1].pinned).toBe(false);
  });
  it('todo fijado: devuelve lo mismo', () => {
    const base = run().plan;
    const previous = { meals: base.meals.map((m) => ({ ...m, pinned: true })) };
    expect(run({ variant: 9 }, EMPTY, { previous }).plan).toEqual(previous);
  });
  it('una comida fijada enorme no rompe las demás', () => {
    const base = run().plan;
    const previous: DietPlan = {
      meals: base.meals.map((m) =>
        m.slot === 'lunch'
          ? { ...m, pinned: true, items: m.items.map((i) => (i.kind === 'food' ? { ...i, grams: i.grams * 5 } : i)) }
          : m,
      ),
    };
    const { plan } = run({}, EMPTY, { previous });
    for (const m of plan.meals) expect(Number.isFinite(mealTotals(m).kcal)).toBe(true);
  });
});

describe('perfil', () => {
  it('la fase elegida cambia el objetivo sin tocar el perfil', () => {
    expect(dietTargets(PROFILE, { goal: 'bulk' }).kcal).toBeGreaterThan(dietTargets(PROFILE, { goal: null }).kcal);
    expect(resolveGoal(PROFILE, { goal: null })).toBe('cut');
  });
  it('en menores de 18 solo hay mantenimiento', () => {
    const minor = { ...PROFILE, age: 16 };
    expect(resolveGoal(minor, { goal: 'cut' })).toBe('maintain');
    expect(dietTargets(minor, { goal: 'cut' })).toEqual(dietTargets({ ...minor, goal: 'maintain' }, { goal: null }));
  });
});

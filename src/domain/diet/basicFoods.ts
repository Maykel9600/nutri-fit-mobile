/**
 * Alimentos básicos incluidos con la app: sin ellos, una instalación nueva no tendría con qué
 * proponer un plan. Valores medios orientativos por 100 g, en el estado que indica el nombre.
 *
 * Viven en el código y no en la base: solo se guardan los que entran en un plan.
 */
import type { MealType } from '@/domain/diary/types';
import type { DietInfo, StoredFood } from '@/domain/foods/types';

import type { Exclusion, FoodCandidate, FoodRole } from './types';

const MAIN: readonly MealType[] = ['lunch', 'dinner'];
const LIGHT: readonly MealType[] = ['breakfast', 'snack'];
const BREAKFAST: readonly MealType[] = ['breakfast'];
const MORNING_AND_MAIN: readonly MealType[] = ['breakfast', 'lunch', 'dinner'];
const BREAD: readonly MealType[] = ['breakfast', 'snack', 'dinner'];

/** Letras: g = sin gluten, l = sin lactosa, v = vegetariano. Mayúscula: no apto. Ausente: no consta. */
function diet(flags: string): DietInfo {
  const read = (c: string) => (flags.includes(c) ? true : flags.includes(c.toUpperCase()) ? false : undefined);
  return { glutenFree: read('g'), lactoseFree: read('l'), vegetarian: read('v') };
}

type Row = [
  id: string,
  es: string,
  en: string,
  role: FoodRole,
  meals: readonly MealType[],
  per100: [kcal: number, protein: number, carbs: number, fat: number, fiber: number],
  flags: string,
  unitG?: number,
];

const ROWS: Row[] = [
  // --- Proteína: comida y cena
  ['chicken', 'Pechuga de pollo a la plancha', 'Grilled chicken breast', 'protein', MAIN, [165, 31, 0, 3.6, 0], 'glV'],
  ['turkey', 'Pechuga de pavo a la plancha', 'Grilled turkey breast', 'protein', MAIN, [147, 30, 0, 2.1, 0], 'glV'],
  ['beef', 'Ternera magra a la plancha', 'Grilled lean beef', 'protein', MAIN, [183, 29, 0, 7.2, 0], 'glV'],
  ['hake', 'Merluza al horno', 'Baked hake', 'protein', MAIN, [95, 20, 0, 1.6, 0], 'glV'],
  ['salmon', 'Salmón al horno', 'Baked salmon', 'protein', MAIN, [206, 22.1, 0, 12.4, 0], 'glV'],
  ['tuna', 'Atún al natural escurrido', 'Tuna in water, drained', 'protein', MAIN, [116, 25.5, 0, 0.8, 0], 'glV'],
  ['prawns', 'Gambas cocidas', 'Cooked prawns', 'protein', MAIN, [99, 24, 0.2, 0.3, 0], 'glV'],
  ['tofu', 'Tofu firme', 'Firm tofu', 'protein', MAIN, [144, 17.3, 2.8, 8.7, 2.3], 'glv'],
  ['tvp', 'Soja texturizada hidratada', 'Textured soy, hydrated', 'protein', MAIN, [110, 17, 10.5, 0.4, 6], 'lv'],
  ['seitan', 'Seitán', 'Seitan', 'protein', MAIN, [140, 25, 6, 1.5, 1], 'Glv'],
  ['eggs', 'Huevo cocido', 'Boiled egg', 'protein', MORNING_AND_MAIN, [155, 12.6, 1.1, 10.6, 0], 'glv', 50],
  ['egg-whites', 'Claras de huevo cocinadas', 'Cooked egg whites', 'protein', MORNING_AND_MAIN, [52, 10.9, 0.7, 0.2, 0], 'glv'],
  // --- Proteína: desayuno y merienda
  ['skyr', 'Skyr natural', 'Plain skyr', 'protein', LIGHT, [63, 11, 4, 0.2, 0], 'gLv'],
  ['quark', 'Queso fresco batido 0 %', 'Fat-free quark', 'protein', LIGHT, [47, 8, 3.6, 0.2, 0], 'gLv'],
  ['quark-lf', 'Queso fresco batido 0 % sin lactosa', 'Lactose-free fat-free quark', 'protein', LIGHT, [47, 8, 3.6, 0.2, 0], 'glv'],
  ['greek-yogurt', 'Yogur griego natural', 'Plain Greek yogurt', 'protein', LIGHT, [97, 9, 4, 5, 0], 'gLv'],
  ['soy-yogurt', 'Yogur de soja natural', 'Plain soy yogurt', 'protein', LIGHT, [46, 4, 2.1, 2.3, 1], 'glv'],
  ['turkey-slices', 'Pechuga de pavo en lonchas', 'Turkey breast slices', 'protein', LIGHT, [100, 20, 1.5, 1.5, 0], 'V'],
  ['whey', 'Proteína whey en polvo', 'Whey protein powder', 'protein', LIGHT, [390, 78, 7, 5.5, 0], 'Lv', 30],
  ['pea-protein', 'Proteína de guisante en polvo', 'Pea protein powder', 'protein', LIGHT, [385, 78, 5, 6, 0], 'lv', 30],
  // --- Carbohidratos
  ['rice', 'Arroz blanco cocido', 'Cooked white rice', 'carb', MAIN, [130, 2.7, 28.2, 0.3, 0.4], 'glv'],
  ['brown-rice', 'Arroz integral cocido', 'Cooked brown rice', 'carb', MAIN, [123, 2.7, 25.6, 1, 1.6], 'glv'],
  ['pasta', 'Pasta cocida', 'Cooked pasta', 'carb', MAIN, [158, 5.8, 30.9, 0.9, 1.8], 'Glv'],
  ['whole-pasta', 'Pasta integral cocida', 'Cooked wholewheat pasta', 'carb', MAIN, [149, 6, 30, 1.7, 3.9], 'Glv'],
  ['potato', 'Patata cocida', 'Boiled potato', 'carb', MAIN, [87, 1.9, 20.1, 0.1, 1.8], 'glv'],
  ['sweet-potato', 'Boniato asado', 'Baked sweet potato', 'carb', MAIN, [90, 2, 20.7, 0.2, 3.3], 'glv'],
  ['quinoa', 'Quinoa cocida', 'Cooked quinoa', 'carb', MAIN, [120, 4.4, 21.3, 1.9, 2.8], 'glv'],
  ['lentils', 'Lentejas cocidas', 'Cooked lentils', 'carb', MAIN, [116, 9, 20.1, 0.4, 7.9], 'glv'],
  ['chickpeas', 'Garbanzos cocidos', 'Cooked chickpeas', 'carb', MAIN, [164, 8.9, 27.4, 2.6, 7.6], 'glv'],
  ['oats', 'Copos de avena', 'Rolled oats', 'carb', LIGHT, [379, 13.2, 67.7, 6.5, 10.1], 'Glv'],
  ['whole-bread', 'Pan integral', 'Wholemeal bread', 'carb', BREAD, [252, 12.5, 42.7, 3.5, 6], 'Glv', 35],
  ['gf-bread', 'Pan sin gluten', 'Gluten-free bread', 'carb', BREAD, [250, 3.5, 48, 4.5, 5], 'gv', 35],
  ['rice-cakes', 'Tortitas de arroz', 'Rice cakes', 'carb', LIGHT, [387, 8.2, 81.5, 2.8, 4.2], 'glv', 9],
  // --- Verdura
  ['broccoli', 'Brócoli cocido', 'Cooked broccoli', 'veg', MAIN, [35, 2.4, 7.2, 0.4, 3.3], 'glv'],
  ['salad', 'Ensalada verde', 'Green salad', 'veg', MAIN, [18, 1, 3.5, 0.2, 1.5], 'glv'],
  ['zucchini', 'Calabacín a la plancha', 'Grilled courgette', 'veg', MAIN, [15, 1.1, 2.7, 0.4, 1], 'glv'],
  ['green-beans', 'Judías verdes cocidas', 'Cooked green beans', 'veg', MAIN, [35, 1.9, 7.9, 0.3, 3.2], 'glv'],
  ['peppers', 'Pimiento asado', 'Roasted pepper', 'veg', MAIN, [28, 0.9, 6.7, 0.2, 1.2], 'glv'],
  ['spinach', 'Espinacas cocidas', 'Cooked spinach', 'veg', MAIN, [23, 3, 3.8, 0.3, 2.4], 'glv'],
  ['mushrooms', 'Champiñones salteados', 'Sautéed mushrooms', 'veg', MAIN, [28, 2.2, 5.3, 0.5, 2.2], 'glv'],
  ['tomato', 'Tomate', 'Tomato', 'veg', MAIN, [18, 0.9, 3.9, 0.2, 1.2], 'glv'],
  // --- Fruta
  ['apple', 'Manzana', 'Apple', 'fruit', LIGHT, [52, 0.3, 13.8, 0.2, 2.4], 'glv', 180],
  ['banana', 'Plátano', 'Banana', 'fruit', LIGHT, [89, 1.1, 22.8, 0.3, 2.6], 'glv', 120],
  ['strawberries', 'Fresas', 'Strawberries', 'fruit', LIGHT, [32, 0.7, 7.7, 0.3, 2], 'glv'],
  ['orange', 'Naranja', 'Orange', 'fruit', LIGHT, [47, 0.9, 11.8, 0.1, 2.4], 'glv', 150],
  ['blueberries', 'Arándanos', 'Blueberries', 'fruit', LIGHT, [57, 0.7, 14.5, 0.3, 2.4], 'glv'],
  ['kiwi', 'Kiwi', 'Kiwi', 'fruit', LIGHT, [61, 1.1, 14.7, 0.5, 3], 'glv', 75],
  ['pear', 'Pera', 'Pear', 'fruit', LIGHT, [57, 0.4, 15.2, 0.1, 3.1], 'glv', 170],
  // --- Grasa
  ['olive-oil', 'Aceite de oliva virgen extra', 'Extra virgin olive oil', 'fat', MAIN, [884, 0, 0, 100, 0], 'glv'],
  ['avocado', 'Aguacate', 'Avocado', 'fat', MORNING_AND_MAIN, [160, 2, 8.5, 14.7, 6.7], 'glv'],
  ['walnuts', 'Nueces', 'Walnuts', 'fat', LIGHT, [654, 15.2, 13.7, 65.2, 6.7], 'glv'],
  ['almonds', 'Almendras', 'Almonds', 'fat', LIGHT, [579, 21.2, 21.6, 49.9, 12.5], 'glv'],
  ['peanut-butter', 'Crema de cacahuete', 'Peanut butter', 'fat', BREAKFAST, [598, 22.2, 22.3, 51.4, 5], 'lv'],
];

export const BASIC_PREFIX = 'custom:builtin-';

export const isBasicId = (id: string) => id.startsWith(BASIC_PREFIX);

export const BASIC_FOODS: readonly FoodCandidate[] = ROWS.map(([id, es, , role, meals, per, flags, unitG]) => {
  const food: StoredFood = {
    id: `${BASIC_PREFIX}${id}`,
    source: 'custom',
    sourceId: `builtin-${id}`,
    name: es,
    per100g: { kcal: per[0], proteinG: per[1], carbsG: per[2], fatG: per[3], fiberG: per[4] },
    ...(unitG ? { servingG: unitG, servingUnit: per[1] >= 70 ? ('scoop' as const) : ('unit' as const) } : {}),
    baseUnit: 'g',
    diet: diet(flags),
    isFavorite: false,
  };
  return { food, origin: 'basic', role, meals };
});

const basicIds = (...ids: string[]) => ids.map((id) => `${BASIC_PREFIX}${id}`);

/** Lo más habitual en casa: va por delante a igualdad de criterios. */
export const EVERYDAY: ReadonlySet<string> = new Set(
  basicIds(
    ...['chicken', 'eggs', 'skyr', 'greek-yogurt', 'rice', 'potato', 'oats', 'whole-bread'],
    ...['broccoli', 'salad', 'apple', 'banana', 'olive-oil', 'walnuts'],
  ),
);

/** Sustitutos: solo se proponen solos con su filtro activo; siempre están entre los equivalentes. */
export const SUBSTITUTE_FOR: Readonly<Record<string, Exclusion>> = Object.fromEntries([
  ...basicIds('gf-bread').map((id) => [id, 'glutenFree']),
  ...basicIds('quark-lf', 'soy-yogurt').map((id) => [id, 'lactoseFree']),
  ...basicIds('tofu', 'tvp', 'seitan', 'pea-protein').map((id) => [id, 'vegetarian']),
]);

/** Parejas que no se proponen en la misma comida. */
export const CLASHES: readonly (readonly string[])[] = [
  basicIds('oats', 'turkey-slices'),
  basicIds('oats', 'eggs'),
  basicIds('oats', 'avocado'),
  basicIds('oats', 'whole-bread'),
  basicIds('skyr', 'avocado'),
  basicIds('quark', 'avocado'),
  basicIds('quark-lf', 'avocado'),
  basicIds('greek-yogurt', 'avocado'),
  basicIds('soy-yogurt', 'avocado'),
  basicIds('lentils', 'chickpeas'),
];

/** Nombre en inglés: el buscador encuentra los básicos en los dos idiomas. */
export const BASIC_ENGLISH: Readonly<Record<string, string>> = Object.fromEntries(
  ROWS.map(([id, , en]) => [`${BASIC_PREFIX}${id}`, en]),
);

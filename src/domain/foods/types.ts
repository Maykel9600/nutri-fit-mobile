export type FoodSource = 'off' | 'usda' | 'custom';

/** Unidad en la que se expresan los valores «por 100» del alimento. */
export type BaseUnit = 'g' | 'ml';
/** Cómo se llama una porción del alimento. */
export type ServingUnit = 'serving' | 'unit' | 'scoop';
/** Unidad en la que el usuario indica una cantidad. */
export type AmountUnit = BaseUnit | ServingUnit;

/** Valores nutricionales por 100 g (o por 100 ml si `baseUnit` es `ml`). */
export interface NutrientsPer100g {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
}

/** Aptitud dietética. Un campo ausente significa «no consta»: nunca se da por apto. */
export interface DietInfo {
  glutenFree?: boolean;
  lactoseFree?: boolean;
  vegetarian?: boolean;
}

/** Alimento normalizado: el resto de la app nunca ve el formato de cada API. */
export interface Food {
  /** `${source}:${sourceId}` */
  id: string;
  source: FoodSource;
  sourceId: string;
  barcode?: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  per100g: NutrientsPer100g;
  /** Tamaño de una porción en la unidad base (g o ml), si se conoce. */
  servingG?: number;
  /** Por defecto `g`. */
  baseUnit?: BaseUnit;
  /** Por defecto `serving`. */
  servingUnit?: ServingUnit;
  diet?: DietInfo;
}

/** Alimento tal como sale de la caché local, con datos propios del usuario. */
export interface StoredFood extends Food {
  isFavorite: boolean;
}

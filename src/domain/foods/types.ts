export type FoodSource = 'off' | 'usda' | 'custom';

/** Valores nutricionales por 100 g. */
export interface NutrientsPer100g {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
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
  /** Gramos de una ración, si la fuente la indica. */
  servingG?: number;
}

/** Alimento tal como sale de la caché local, con datos propios del usuario. */
export interface StoredFood extends Food {
  isFavorite: boolean;
}

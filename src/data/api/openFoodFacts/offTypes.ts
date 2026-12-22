/** Valores numéricos: OFF a veces los devuelve como string. */
type Num = number | string;

export interface OffNutriments {
  'energy-kcal_100g'?: Num;
  'energy-kj_100g'?: Num;
  /** kJ */
  energy_100g?: Num;
  proteins_100g?: Num;
  carbohydrates_100g?: Num;
  fat_100g?: Num;
  fiber_100g?: Num;
}

export interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  generic_name?: string;
  /** API v2: "Marca A, Marca B". Search-a-licious: ["xx:marca-a"]. */
  brands?: string | string[];
  image_front_small_url?: string;
  serving_quantity?: Num;
  nutriments?: OffNutriments;
  /** La búsqueda de texto solo devuelve `ingredients_analysis_tags`; el código de barras, las tres. */
  labels_tags?: string[];
  allergens_tags?: string[];
  ingredients_analysis_tags?: string[];
}

/** Respuesta de search.openfoodfacts.org/search (search-a-licious). */
export interface OffSearchResponse {
  count: number;
  page: number;
  page_size: number;
  page_count: number;
  hits: OffProduct[];
}

/** Respuesta de /api/v2/product/{code}. */
export interface OffProductResponse {
  code?: string;
  status: 0 | 1;
  status_verbose?: string;
  product?: OffProduct;
}

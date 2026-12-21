export interface UsdaFoodNutrient {
  nutrientId: number;
  nutrientName?: string;
  unitName?: string;
  value?: number;
}

export interface UsdaSearchFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  gtinUpc?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients: UsdaFoodNutrient[];
}

/** Respuesta de /fdc/v1/foods/search (valores por 100 g). */
export interface UsdaSearchResponse {
  totalHits: number;
  currentPage: number;
  totalPages: number;
  foods: UsdaSearchFood[];
}

import type { Food, FoodSource } from '@/domain/foods/types';

export const PAGE_SIZE = 20;

export interface FoodPage {
  items: Food[];
  hasMore: boolean;
}

/** Contrato común de las APIs de alimentos: permite alternar Open Food Facts y USDA sin tocar la UI. */
export interface FoodDataSource {
  readonly source: Exclude<FoodSource, 'custom'>;
  search(query: string, page: number, signal?: AbortSignal): Promise<FoodPage>;
  /** null si el producto no existe en la fuente. */
  getByBarcode(barcode: string, signal?: AbortSignal): Promise<Food | null>;
}

export const isFood = (f: Food | null): f is Food => f !== null;

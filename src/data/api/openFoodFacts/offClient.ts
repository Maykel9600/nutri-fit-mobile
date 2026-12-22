import { type FoodDataSource, isFood, PAGE_SIZE } from '@/data/api/FoodDataSource';
import { type FetchJson, getJson, NetworkError } from '@/data/api/http';
import { env } from '@/lib/env';

import { mapOffProduct } from './offMapper';
import type { OffProductResponse, OffSearchResponse } from './offTypes';

/**
 * Búsqueda de texto: search-a-licious (el antiguo /cgi/search.pl ahora exige cuenta de OFF).
 * Código de barras: API v2 de producto.
 */
export const OFF_SEARCH_URL = 'https://search.openfoodfacts.org/search';
export const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product';

export const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_es',
  'generic_name',
  'brands',
  'image_front_small_url',
  'serving_quantity',
  'nutriments',
  'labels_tags',
  'allergens_tags',
  'ingredients_analysis_tags',
].join(',');

export function createOffDataSource(fetchJson: FetchJson = getJson): FoodDataSource {
  const headers = { 'User-Agent': env.offUserAgent };

  return {
    source: 'off',

    async search(query, page, signal) {
      const url =
        `${OFF_SEARCH_URL}?q=${encodeURIComponent(query)}&page=${page}&page_size=${PAGE_SIZE}` +
        `&langs=es&fields=${OFF_FIELDS}`;
      const res = await fetchJson<OffSearchResponse>(url, { headers, signal });
      return {
        items: (res.hits ?? []).map((p) => mapOffProduct(p)).filter(isFood),
        hasMore: res.page < res.page_count,
      };
    },

    async getByBarcode(barcode, signal) {
      const url = `${OFF_PRODUCT_URL}/${encodeURIComponent(barcode)}?fields=${OFF_FIELDS}`;
      try {
        const res = await fetchJson<OffProductResponse>(url, { headers, signal });
        return res.status === 1 && res.product ? mapOffProduct(res.product, barcode) : null;
      } catch (e) {
        if (e instanceof NetworkError && e.status === 404) return null;
        throw e;
      }
    },
  };
}

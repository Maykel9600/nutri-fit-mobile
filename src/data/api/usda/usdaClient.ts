import { type FoodDataSource, isFood, PAGE_SIZE } from '@/data/api/FoodDataSource';
import { type FetchJson, getJson } from '@/data/api/http';
import { env } from '@/lib/env';

import { mapUsdaFood } from './usdaMapper';
import type { UsdaSearchResponse } from './usdaTypes';

export const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';

/** Quita ceros a la izquierda para comparar EAN-13 con UPC-A. */
const sameGtin = (a: string, b: string) => a.replace(/^0+/, '') === b.replace(/^0+/, '');

export function createUsdaDataSource(
  fetchJson: FetchJson = getJson,
  apiKey: string = env.usdaApiKey,
): FoodDataSource {
  const base = `${USDA_SEARCH_URL}?api_key=${encodeURIComponent(apiKey)}`;

  return {
    source: 'usda',

    async search(query, page, signal) {
      // Alimentos genéricos (Foundation + SR Legacy): los "Branded" son casi todos de EE. UU.
      const url =
        `${base}&query=${encodeURIComponent(query)}&pageSize=${PAGE_SIZE}&pageNumber=${page}` +
        `&dataType=${encodeURIComponent('Foundation,SR Legacy')}`;
      const res = await fetchJson<UsdaSearchResponse>(url, { signal });
      return {
        items: (res.foods ?? []).map(mapUsdaFood).filter(isFood),
        hasMore: res.currentPage < res.totalPages,
      };
    },

    async getByBarcode(barcode, signal) {
      const url = `${base}&query=${encodeURIComponent(barcode)}&dataType=Branded&pageSize=5`;
      const res = await fetchJson<UsdaSearchResponse>(url, { signal });
      const match = (res.foods ?? []).find((f) => f.gtinUpc && sameGtin(f.gtinUpc, barcode));
      return match ? mapUsdaFood(match) : null;
    },
  };
}

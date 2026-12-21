import { createOffDataSource } from '@/data/api/openFoodFacts/offClient';
import { createUsdaDataSource } from '@/data/api/usda/usdaClient';
import { env } from '@/lib/env';

import { createFoodRepository } from './foodRepository.core';
import { sqliteFoodStore } from './sqliteFoodStore';

export type { DataOrigin, FoodRepository, SearchResult } from './foodRepository.core';

/** Instancia de la app: la fuente se elige con EXPO_PUBLIC_FOOD_SOURCE (off | usda). */
export const foodRepository = createFoodRepository({
  remote: env.foodSource === 'usda' ? createUsdaDataSource() : createOffDataSource(),
  store: sqliteFoodStore,
});

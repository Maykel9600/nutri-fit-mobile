export type FoodSourceSetting = 'off' | 'usda';

export const env = {
  foodSource: (process.env.EXPO_PUBLIC_FOOD_SOURCE === 'usda' ? 'usda' : 'off') as FoodSourceSetting,
  usdaApiKey: process.env.EXPO_PUBLIC_USDA_API_KEY ?? 'DEMO_KEY',
  /** Open Food Facts exige un User-Agent identificable. Cambia el contacto por el tuyo. */
  offUserAgent: 'NutriFit/1.0 (portfolio; contacto@ejemplo.com)',
} as const;

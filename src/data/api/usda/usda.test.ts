import { describe, expect, it, jest } from '@jest/globals';

import searchFixture from './__fixtures__/search.json';
import { createUsdaDataSource } from './usdaClient';
import { mapUsdaFood } from './usdaMapper';
import type { UsdaSearchFood } from './usdaTypes';

describe('mapUsdaFood (respuesta real)', () => {
  it('mapea un alimento SR Legacy', () => {
    const food = mapUsdaFood(searchFixture.foods[1] as UsdaSearchFood);
    expect(food).toEqual({
      id: 'usda:170903',
      source: 'usda',
      sourceId: '170903',
      barcode: undefined,
      name: 'Yogurt, Greek, plain, lowfat',
      brand: undefined,
      per100g: { kcal: 73, proteinG: 10, carbsG: 3.9, fatG: 1.9, fiberG: 0 },
      servingG: undefined,
    });
  });

  it('mapea todos los alimentos del fixture', () => {
    expect(searchFixture.foods.map((f) => mapUsdaFood(f as UsdaSearchFood)).every(Boolean)).toBe(true);
  });
});

describe('mapUsdaFood (casos límite)', () => {
  const base: UsdaSearchFood = { fdcId: 1, description: 'Test', foodNutrients: [] };

  it('usa la energía Atwater (2047) si falta la 1008', () => {
    const food = mapUsdaFood({ ...base, foodNutrients: [{ nutrientId: 2047, unitName: 'KCAL', value: 120 }] });
    expect(food?.per100g.kcal).toBe(120);
  });

  it('convierte kJ a kcal', () => {
    const food = mapUsdaFood({ ...base, foodNutrients: [{ nutrientId: 1008, unitName: 'kJ', value: 418.4 }] });
    expect(food?.per100g.kcal).toBe(100);
  });

  it('descarta alimentos sin energía', () => {
    expect(mapUsdaFood(base)).toBeNull();
  });

  it('solo acepta raciones en gramos', () => {
    const nutrients = [{ nutrientId: 1008, unitName: 'KCAL', value: 50 }];
    expect(mapUsdaFood({ ...base, foodNutrients: nutrients, servingSize: 30, servingSizeUnit: 'g' })?.servingG).toBe(30);
    expect(mapUsdaFood({ ...base, foodNutrients: nutrients, servingSize: 240, servingSizeUnit: 'ml' })?.servingG).toBeUndefined();
  });
});

describe('createUsdaDataSource', () => {
  it('construye la URL con la clave y la paginación', async () => {
    const fetchJson = jest.fn(async (_url: string) => searchFixture);
    const page = await createUsdaDataSource(fetchJson as never, 'KEY').search('greek yogurt', 2);
    const url = fetchJson.mock.calls[0][0];
    expect(url).toContain('api_key=KEY');
    expect(url).toContain('query=greek%20yogurt');
    expect(url).toContain('pageNumber=2');
    expect(page.hasMore).toBe(true);
  });

  it('busca por código comparando UPC y EAN sin ceros iniciales', async () => {
    const fetchJson = jest.fn(async () => ({
      totalHits: 1,
      currentPage: 1,
      totalPages: 1,
      foods: [
        { fdcId: 9, description: 'Bar', gtinUpc: '012345678905', foodNutrients: [{ nutrientId: 1008, value: 400 }] },
      ],
    }));
    const food = await createUsdaDataSource(fetchJson as never, 'KEY').getByBarcode('0012345678905');
    expect(food?.id).toBe('usda:9');
  });
});

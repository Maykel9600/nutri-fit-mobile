import { describe, expect, it, jest } from '@jest/globals';

import { NetworkError } from '../http';
import productFixture from './__fixtures__/product.json';
import searchFixture from './__fixtures__/search.json';
import { createOffDataSource } from './offClient';
import { cleanBrand, mapDiet, mapOffProduct } from './offMapper';
import type { OffProduct } from './offTypes';

describe('mapOffProduct (respuestas reales)', () => {
  it('mapea un resultado de search-a-licious', () => {
    const food = mapOffProduct(searchFixture.hits[0] as OffProduct);
    expect(food).toEqual({
      id: 'off:18429350',
      source: 'off',
      sourceId: '18429350',
      barcode: '18429350',
      name: 'Yogur Oikos Griego Natural No Endulzado',
      brand: 'Danone',
      imageUrl: expect.stringContaining('https://'),
      per100g: expect.objectContaining({ kcal: 98, proteinG: 4.6 }),
      servingG: 150,
    });
  });

  it('mapea todos los resultados válidos del fixture', () => {
    const foods = searchFixture.hits.map((h) => mapOffProduct(h as OffProduct));
    expect(foods.every((f) => f !== null && f.per100g.kcal > 0)).toBe(true);
  });

  it('mapea el producto de la API v2 (Nutella)', () => {
    const food = mapOffProduct(productFixture.product as OffProduct);
    expect(food?.name).toBe('Nutella');
    expect(food?.brand).toBe('Ferrero');
    expect(food?.per100g.kcal).toBe(539);
  });
});

describe('mapOffProduct (datos incompletos)', () => {
  it('calcula kcal desde kJ si falta energy-kcal', () => {
    const food = mapOffProduct({ code: '1', product_name: 'X', nutriments: { 'energy-kj_100g': '418,4' } });
    expect(food?.per100g.kcal).toBe(100);
  });

  it('descarta productos sin nombre, sin energía o con energía imposible', () => {
    expect(mapOffProduct({ code: '1', nutriments: { 'energy-kcal_100g': 100 } })).toBeNull();
    expect(mapOffProduct({ code: '1', product_name: 'X', nutriments: {} })).toBeNull();
    expect(mapOffProduct({ code: '1', product_name: 'X', nutriments: { 'energy-kcal_100g': 2000 } })).toBeNull();
  });

  it('usa el código pedido si el producto no lo trae', () => {
    expect(mapOffProduct({ product_name: 'X', nutriments: { 'energy-kcal_100g': 1 } }, '123')?.id).toBe('off:123');
  });
});

describe('cleanBrand', () => {
  it('limpia etiquetas de taxonomía', () => {
    expect(cleanBrand(['xx:cuisine-co'])).toBe('Cuisine Co');
    expect(cleanBrand(['xx:MERCADONA'])).toBe('MERCADONA');
    expect(cleanBrand('Ferrero, Nutella')).toBe('Ferrero');
    expect(cleanBrand(undefined)).toBeUndefined();
  });
});

describe('createOffDataSource', () => {
  it('construye la URL de búsqueda y calcula si hay más páginas', async () => {
    const fetchJson = jest.fn(async (_url: string) => searchFixture);
    const page = await createOffDataSource(fetchJson as never).search('yogur griego', 1);
    expect(fetchJson.mock.calls[0][0]).toContain('search.openfoodfacts.org/search?q=yogur%20griego&page=1');
    expect(page.hasMore).toBe(true);
    expect(page.items.length).toBe(searchFixture.hits.length);
  });

  it('devuelve null si el código no existe (status 0 o HTTP 404)', async () => {
    const notFound = createOffDataSource((async () => ({ status: 0 })) as never);
    expect(await notFound.getByBarcode('00000000')).toBeNull();

    const http404 = createOffDataSource((async () => {
      throw new NetworkError('http', 'not found', 404);
    }) as never);
    expect(await http404.getByBarcode('00000000')).toBeNull();
  });

  it('propaga los errores de red', async () => {
    const offline = createOffDataSource((async () => {
      throw new NetworkError('offline', 'sin red');
    }) as never);
    await expect(offline.getByBarcode('3017624010701')).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('mapDiet', () => {
  it('lee etiquetas y alérgenos, y no deduce nada si faltan', () => {
    expect(mapDiet({ labels_tags: ['en:no-gluten'], allergens_tags: ['en:milk'], ingredients_analysis_tags: ['en:vegetarian'] })).toEqual({
      glutenFree: true,
      lactoseFree: false,
      vegetarian: true,
    });
    expect(mapDiet({ labels_tags: ['en:no-lactose'], allergens_tags: ['en:milk', 'en:gluten'] })).toEqual({
      glutenFree: false,
      lactoseFree: true,
    });
    expect(mapDiet({ allergens_tags: [], ingredients_analysis_tags: ['en:vegetarian-status-unknown'] })).toBeUndefined();
  });
});

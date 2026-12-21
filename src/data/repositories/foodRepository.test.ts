import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { FoodDataSource, FoodPage } from '../api/FoodDataSource';
import { NetworkError } from '../api/http';
import type { Food, StoredFood } from '@/domain/foods/types';

import { createFoodRepository, type FoodStore, type SaveSearchInput } from './foodRepository.core';

const food = (id: string, name: string, barcode?: string): Food => ({
  id: `off:${id}`,
  source: 'off',
  sourceId: id,
  barcode,
  name,
  per100g: { kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 },
});

/** FoodStore en memoria con la misma semántica que la versión SQLite. */
function memoryStore(): FoodStore & { foods: Map<string, StoredFood>; searches: Map<string, SaveSearchInput> } {
  const foods = new Map<string, StoredFood>();
  const searches = new Map<string, SaveSearchInput>();
  const used = new Map<string, string>();
  return {
    foods,
    searches,
    async upsertFoods(list) {
      for (const f of list) foods.set(f.id, { ...f, isFavorite: foods.get(f.id)?.isFavorite ?? false });
    },
    async getFoodsByIds(ids) {
      return ids.map((id) => foods.get(id)).filter((f): f is StoredFood => !!f);
    },
    async getSearch(key) {
      const s = searches.get(key);
      return s ? { foodIds: s.foodIds, hasMore: s.hasMore, fetchedAt: s.fetchedAt } : null;
    },
    async saveSearch(input) {
      searches.set(input.key, input);
    },
    async searchLocal(q) {
      return [...foods.values()].filter((f) => f.name.toLowerCase().includes(q));
    },
    async getByBarcode(code) {
      return [...foods.values()].find((f) => f.barcode === code) ?? null;
    },
    async setFavorite(id, fav) {
      const f = foods.get(id);
      if (f) foods.set(id, { ...f, isFavorite: fav });
    },
    async listFavorites() {
      return [...foods.values()].filter((f) => f.isFavorite);
    },
    async listOwn() {
      return [...foods.values()].filter((f) => f.source === 'custom' || f.isFavorite);
    },
    async archive(id) {
      foods.delete(id);
    },
    async listRecentQueries() {
      return [...searches.values()].map((s) => s.query);
    },
    async markUsed(id, at) {
      used.set(id, at);
    },
    async listRecentFoods(limit) {
      return [...used.entries()]
        .sort((a, b) => b[1].localeCompare(a[1]))
        .slice(0, limit)
        .map(([id]) => foods.get(id))
        .filter((f): f is StoredFood => !!f);
    },
  };
}

const offline = () => new NetworkError('offline', 'sin red');

function fakeRemote(page: FoodPage = { items: [food('1', 'Yogur griego'), food('2', 'Yogur natural')], hasMore: true }) {
  const search = jest.fn<FoodDataSource['search']>(async () => page);
  const getByBarcode = jest.fn<FoodDataSource['getByBarcode']>(async () => food('3', 'Nutella', '3017624010701'));
  const remote: FoodDataSource = { source: 'off', search, getByBarcode };
  return { remote, search, getByBarcode };
}

describe('foodRepository.search', () => {
  let store: ReturnType<typeof memoryStore>;
  let clock: Date;
  const now = () => clock;

  beforeEach(() => {
    store = memoryStore();
    clock = new Date('2026-12-21T10:00:00Z');
  });

  it('pide a la API, guarda en caché y normaliza la consulta', async () => {
    const { remote, search } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });

    const res = await repo.search('  Yogur ', 1);

    expect(search).toHaveBeenCalledWith('yogur', 1, undefined);
    expect(res.origin).toBe('remote');
    expect(res.items.map((f) => f.name)).toEqual(['Yogur griego', 'Yogur natural']);
    expect(store.searches.get('off|yogur|1')?.foodIds).toEqual(['off:1', 'off:2']);
  });

  it('usa la caché fresca sin llamar a la red', async () => {
    const { remote, search } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });
    await repo.search('yogur', 1);

    clock = new Date('2026-12-21T20:00:00Z'); // +10 h
    const res = await repo.search('YOGUR', 1);

    expect(search).toHaveBeenCalledTimes(1);
    expect(res.origin).toBe('cache');
    expect(res.hasMore).toBe(true);
  });

  it('vuelve a la red cuando la caché caduca (24 h)', async () => {
    const { remote, search } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });
    await repo.search('yogur', 1);

    clock = new Date('2026-12-22T11:00:00Z'); // +25 h
    const res = await repo.search('yogur', 1);

    expect(search).toHaveBeenCalledTimes(2);
    expect(res.origin).toBe('remote');
  });

  it('sin conexión devuelve la caché caducada y no ofrece más páginas', async () => {
    const { remote, search } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });
    await repo.search('yogur', 1);

    clock = new Date('2026-12-23T10:00:00Z');
    search.mockRejectedValueOnce(offline());
    const res = await repo.search('yogur', 1);

    expect(res.origin).toBe('offline');
    expect(res.items).toHaveLength(2);
    expect(res.hasMore).toBe(false);
  });

  it('sin conexión y sin caché busca en los alimentos ya guardados', async () => {
    const { remote, search } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });
    await repo.search('yogur', 1);

    search.mockRejectedValueOnce(offline());
    const res = await repo.search('griego', 1);

    expect(res.origin).toBe('offline');
    expect(res.items.map((f) => f.name)).toEqual(['Yogur griego']);
  });

  it('propaga errores que no son de conectividad (p. ej. 429)', async () => {
    const { remote, search } = fakeRemote();
    search.mockRejectedValueOnce(new NetworkError('http', 'too many', 429));
    const repo = createFoodRepository({ remote, store, now });

    await expect(repo.search('yogur', 1)).rejects.toMatchObject({ status: 429 });
  });

  it('conserva el favorito al refrescar un alimento desde la API', async () => {
    const { remote } = fakeRemote();
    const repo = createFoodRepository({ remote, store, now });
    await repo.search('yogur', 1);
    await repo.setFavorite('off:1', true);

    clock = new Date('2026-12-25T10:00:00Z');
    const res = await repo.search('yogur', 1);

    expect(res.items[0].isFavorite).toBe(true);
    expect((await repo.listFavorites()).map((f) => f.id)).toEqual(['off:1']);
  });
});

describe('foodRepository.getByBarcode', () => {
  it('guarda el producto encontrado', async () => {
    const store = memoryStore();
    const { remote } = fakeRemote();
    const res = await createFoodRepository({ remote, store }).getByBarcode(' 3017624010701 ');

    expect(res.origin).toBe('remote');
    expect(res.food?.name).toBe('Nutella');
    expect(store.foods.has('off:3')).toBe(true);
  });

  it('devuelve null si no existe', async () => {
    const { remote, getByBarcode } = fakeRemote();
    getByBarcode.mockResolvedValueOnce(null);
    const res = await createFoodRepository({ remote, store: memoryStore() }).getByBarcode('00000000');
    expect(res.food).toBeNull();
  });

  it('sin conexión usa el producto guardado o propaga el error', async () => {
    const store = memoryStore();
    const { remote, getByBarcode } = fakeRemote();
    const repo = createFoodRepository({ remote, store });
    await repo.getByBarcode('3017624010701');

    getByBarcode.mockRejectedValue(offline());
    expect((await repo.getByBarcode('3017624010701')).origin).toBe('offline');
    await expect(repo.getByBarcode('11111111')).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('foodRepository: recientes', () => {
  it('ordena por último uso y lee alimentos guardados por id', async () => {
    let t = 0;
    const now = () => new Date(Date.UTC(2026, 11, 21, 10, 0, t++));
    const store = memoryStore();
    const repo = createFoodRepository({ remote: fakeRemote().remote, store, now });
    await repo.search('yogur', 1);

    await repo.markUsed('off:1');
    await repo.markUsed('off:2');
    await repo.markUsed('off:1');

    expect((await repo.listRecentFoods()).map((f) => f.id)).toEqual(['off:1', 'off:2']);
    expect((await repo.getById('off:2'))?.name).toBe('Yogur natural');
    expect(await repo.getById('off:999')).toBeNull();
  });
});

describe('alimentos propios en la búsqueda', () => {
  const own: Food = { ...food('x', 'Yogur casero'), id: 'custom:u-1', source: 'custom', sourceId: 'u-1' };

  it('aparecen primero, sin duplicar, y solo en la primera página', async () => {
    const store = memoryStore();
    await store.upsertFoods([own, food('2', 'Yogur natural')], '2026-12-21T00:00:00Z');
    await store.setFavorite('off:2', true);
    const repo = createFoodRepository({ remote: fakeRemote().remote, store });
    const first = await repo.search('yogur', 1);
    expect(first.items.map((f) => f.id)).toEqual(['custom:u-1', 'off:2', 'off:1']);
    const second = await repo.search('yogur', 2);
    expect(second.items.map((f) => f.id)).not.toContain('custom:u-1');
  });

  it('siguen disponibles aunque el servicio falle', async () => {
    const store = memoryStore();
    const { remote, search } = fakeRemote();
    search.mockRejectedValue(new NetworkError('http', 'límite', 429));
    const repo = createFoodRepository({ remote, store });
    await expect(repo.search('yogur', 1)).rejects.toThrow();
    await repo.saveCustom(own);
    expect(await repo.search('yogur', 1)).toMatchObject({ items: [{ id: 'custom:u-1' }], hasMore: false });
    expect(await repo.listCustom()).toHaveLength(1);
  });
});

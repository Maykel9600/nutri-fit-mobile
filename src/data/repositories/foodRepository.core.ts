import { type FoodDataSource, PAGE_SIZE } from '@/data/api/FoodDataSource';
import { isConnectivityError } from '@/data/api/http';
import { isUserFood, matchOwnFoods } from '@/domain/foods/customFood';
import { normalizeQuery } from '@/domain/foods/query';
import type { Food, StoredFood } from '@/domain/foods/types';

export const SEARCH_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface CachedSearch {
  foodIds: string[];
  hasMore: boolean;
  fetchedAt: string;
}

export interface SaveSearchInput extends CachedSearch {
  key: string;
  source: string;
  query: string;
  page: number;
}

/** Persistencia local que necesita el repositorio (SQLite en la app, memoria en los tests). */
export interface FoodStore {
  upsertFoods(foods: Food[], fetchedAt: string): Promise<void>;
  getFoodsByIds(ids: string[]): Promise<StoredFood[]>;
  getSearch(key: string): Promise<CachedSearch | null>;
  saveSearch(input: SaveSearchInput): Promise<void>;
  searchLocal(query: string, limit: number): Promise<StoredFood[]>;
  getByBarcode(barcode: string): Promise<StoredFood | null>;
  setFavorite(id: string, favorite: boolean): Promise<void>;
  listFavorites(): Promise<StoredFood[]>;
  listRecentQueries(source: string, limit: number): Promise<string[]>;
  /** Marca un alimento como usado (para la lista de recientes). */
  markUsed(id: string, at: string): Promise<void>;
  listRecentFoods(limit: number): Promise<StoredFood[]>;
  /** Alimentos creados por el usuario y favoritos, sin los archivados. */
  listOwn(): Promise<StoredFood[]>;
  /** Oculta un alimento propio sin borrarlo: el historial y las recetas lo siguen usando. */
  archive(id: string): Promise<void>;
}

/** De dónde salen los datos: la UI lo usa para avisar del modo sin conexión. */
export type DataOrigin = 'remote' | 'cache' | 'offline';

export interface SearchResult {
  items: StoredFood[];
  hasMore: boolean;
  origin: DataOrigin;
}

export interface BarcodeResult {
  food: StoredFood | null;
  origin: DataOrigin;
}

export interface FoodRepository {
  readonly source: FoodDataSource['source'];
  search(query: string, page: number, signal?: AbortSignal): Promise<SearchResult>;
  getByBarcode(barcode: string, signal?: AbortSignal): Promise<BarcodeResult>;
  setFavorite(id: string, favorite: boolean): Promise<void>;
  listFavorites(): Promise<StoredFood[]>;
  listRecentQueries(limit?: number): Promise<string[]>;
  /** Alimento ya guardado en el dispositivo (sin red). */
  getById(id: string): Promise<StoredFood | null>;
  markUsed(id: string): Promise<void>;
  listRecentFoods(limit?: number): Promise<StoredFood[]>;
  /** Alimentos creados por el usuario (sin los de ejemplo ni los que trae la app). */
  listCustom(): Promise<StoredFood[]>;
  /** Crea o actualiza un alimento propio. */
  saveCustom(food: Food): Promise<StoredFood>;
  archiveCustom(id: string): Promise<void>;
}

interface Deps {
  remote: FoodDataSource;
  store: FoodStore;
  now?: () => Date;
  ttlMs?: number;
}

/**
 * Estrategia de búsqueda:
 * 1. Caché fresca (< 24 h) → sin red.
 * 2. Si no, API remota → se guarda en SQLite.
 * 3. En la primera página, los alimentos propios y favoritos que coinciden van siempre delante.
 * 4. Sin conexión (o servidor caído) → caché caducada o búsqueda local en alimentos ya vistos.
 */
export function createFoodRepository({ remote, store, now = () => new Date(), ttlMs = SEARCH_CACHE_TTL_MS }: Deps): FoodRepository {
  const isFresh = (c: CachedSearch) => now().getTime() - new Date(c.fetchedAt).getTime() < ttlMs;

  const searchRemoteOrCache = async (query: string, page: number, signal?: AbortSignal): Promise<SearchResult> => {
      const key = `${remote.source}|${query}|${page}`;
      const cached = await store.getSearch(key);

      if (cached && isFresh(cached)) {
        return { items: await store.getFoodsByIds(cached.foodIds), hasMore: cached.hasMore, origin: 'cache' };
      }

      try {
        const res = await remote.search(query, page, signal);
        const fetchedAt = now().toISOString();
        const foodIds = res.items.map((f) => f.id);
        await store.upsertFoods(res.items, fetchedAt);
        await store.saveSearch({ key, source: remote.source, query, page, foodIds, hasMore: res.hasMore, fetchedAt });
        return { items: await store.getFoodsByIds(foodIds), hasMore: res.hasMore, origin: 'remote' };
      } catch (e) {
        if (!isConnectivityError(e)) throw e;
        // Sin red no podemos pedir más páginas: hasMore = false.
        if (cached) return { items: await store.getFoodsByIds(cached.foodIds), hasMore: false, origin: 'offline' };
        if (page > 1) throw e;
        return { items: await store.searchLocal(query, PAGE_SIZE), hasMore: false, origin: 'offline' };
      }
  };

  return {
    source: remote.source,

    async search(rawQuery, page, signal) {
      const query = normalizeQuery(rawQuery);
      if (page > 1) return searchRemoteOrCache(query, page, signal);
      const own = matchOwnFoods(await store.listOwn(), query);
      let result: SearchResult;
      try {
        result = await searchRemoteOrCache(query, page, signal);
      } catch (error) {
        // El servicio falla, pero lo del usuario está en el dispositivo: se muestra igualmente.
        if (own.length === 0 || signal?.aborted) throw error;
        return { items: own, hasMore: false, origin: 'cache' };
      }
      const ownIds = new Set(own.map((f) => f.id));
      return { ...result, items: [...own, ...result.items.filter((f) => !ownIds.has(f.id))] };
    },

    async getByBarcode(barcode, signal) {
      const code = barcode.trim();
      try {
        const food = await remote.getByBarcode(code, signal);
        if (!food) return { food: null, origin: 'remote' };
        await store.upsertFoods([food], now().toISOString());
        const [stored] = await store.getFoodsByIds([food.id]);
        return { food: stored ?? null, origin: 'remote' };
      } catch (e) {
        if (!isConnectivityError(e)) throw e;
        const local = await store.getByBarcode(code);
        if (local) return { food: local, origin: 'offline' };
        throw e;
      }
    },

    setFavorite: (id, favorite) => store.setFavorite(id, favorite),
    listFavorites: () => store.listFavorites(),
    listRecentQueries: (limit = 8) => store.listRecentQueries(remote.source, limit),
    getById: async (id) => (await store.getFoodsByIds([id]))[0] ?? null,
    markUsed: (id) => store.markUsed(id, now().toISOString()),
    listRecentFoods: (limit = 10) => store.listRecentFoods(limit),
    listCustom: async () => (await store.listOwn()).filter(isUserFood),
    async saveCustom(food) {
      await store.upsertFoods([food], now().toISOString());
      const [stored] = await store.getFoodsByIds([food.id]);
      return stored;
    },
    archiveCustom: (id) => store.archive(id),
  };
}

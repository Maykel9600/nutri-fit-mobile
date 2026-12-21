import type { Food } from '@/domain/foods/types';

import type { OffProduct } from './offTypes';

const KJ_PER_KCAL = 4.184;
const MAX_KCAL_PER_100G = 900; // la grasa pura tiene ~900 kcal/100 g: por encima es un dato corrupto

const round1 = (n: number) => Math.round(n * 10) / 10;

export function toNumber(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** "xx:cuisine-co" → "Cuisine Co"; "Ferrero, Nutella" → "Ferrero". */
export function cleanBrand(brands: OffProduct['brands']): string | undefined {
  const first = Array.isArray(brands) ? brands[0] : brands?.split(',')[0];
  const raw = first?.replace(/^[a-z]{2}:/, '').trim();
  if (!raw) return undefined;
  if (raw !== raw.toLowerCase()) return raw; // respeta mayúsculas originales
  return raw.replace(/-/g, ' ').replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
}

/** Devuelve null si el producto no sirve para registrar (sin código, sin nombre o sin energía). */
export function mapOffProduct(p: OffProduct, fallbackCode?: string): Food | null {
  const code = (p.code || fallbackCode || '').trim();
  const name = (p.product_name_es || p.product_name || p.generic_name || '').trim();
  const n = p.nutriments ?? {};
  const kj = toNumber(n['energy-kj_100g']) ?? toNumber(n.energy_100g);
  const kcal = toNumber(n['energy-kcal_100g']) ?? (kj !== undefined ? kj / KJ_PER_KCAL : undefined);

  if (!code || !name || kcal === undefined || kcal > MAX_KCAL_PER_100G) return null;

  const fiber = toNumber(n.fiber_100g);
  return {
    id: `off:${code}`,
    source: 'off',
    sourceId: code,
    barcode: code,
    name,
    brand: cleanBrand(p.brands),
    imageUrl: p.image_front_small_url || undefined,
    per100g: {
      kcal: Math.round(kcal),
      proteinG: round1(toNumber(n.proteins_100g) ?? 0),
      carbsG: round1(toNumber(n.carbohydrates_100g) ?? 0),
      fatG: round1(toNumber(n.fat_100g) ?? 0),
      ...(fiber !== undefined ? { fiberG: round1(fiber) } : {}),
    },
    servingG: toNumber(p.serving_quantity) || undefined,
  };
}

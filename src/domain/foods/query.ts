/** Mínimo de caracteres antes de llamar a la API (cuida los límites de uso). */
export const MIN_QUERY_LENGTH = 3;

/** Normaliza una búsqueda para usarla como clave de caché: minúsculas, sin espacios sobrantes. */
export function normalizeQuery(raw: string): string {
  return raw.replace(/\|/g, ' ').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** EAN-8, UPC-A (12), EAN-13 o GTIN-14. */
export function isBarcode(query: string): boolean {
  return /^\d{8,14}$/.test(query.trim());
}

export function isSearchable(query: string): boolean {
  return isBarcode(query) || normalizeQuery(query).length >= MIN_QUERY_LENGTH;
}

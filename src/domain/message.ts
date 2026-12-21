import type { MessageKey } from '@/i18n/es';

/**
 * Texto pendiente de traducir: el dominio decide QUÉ decir (clave + datos) y la UI en qué idioma.
 * El import es solo de tipo: el dominio no depende de los diccionarios en ejecución.
 */
export interface Msg {
  key: MessageKey;
  params?: Record<string, string | number>;
}

export const msg = (key: MessageKey, params?: Msg['params']): Msg => (params ? { key, params } : { key });

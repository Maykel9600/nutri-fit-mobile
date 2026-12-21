import { NetworkError } from '@/data/api/http';

/** Traduce errores técnicos a mensajes para el usuario. */
export function foodErrorMessage(error: unknown): string {
  if (!(error instanceof NetworkError)) return 'Algo salió mal al buscar. Inténtalo de nuevo.';
  switch (error.kind) {
    case 'offline':
      return 'Sin conexión y sin resultados guardados para esta búsqueda.';
    case 'timeout':
      return 'El servicio de alimentos tarda demasiado en responder.';
    case 'parse':
      return 'El servicio de alimentos devolvió una respuesta inesperada.';
    case 'http':
      if (error.status === 429) return 'Demasiadas búsquedas seguidas. Espera un minuto y vuelve a intentarlo.';
      if ((error.status ?? 0) >= 500) return 'El servicio de alimentos no está disponible ahora mismo.';
      return `No se pudo completar la búsqueda (error ${error.status}).`;
  }
}

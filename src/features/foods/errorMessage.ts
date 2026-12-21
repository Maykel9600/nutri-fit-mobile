import { NetworkError } from '@/data/api/http';
import type { I18n } from '@/i18n/i18n';

/** Traduce errores técnicos a mensajes para el usuario. */
export function foodErrorMessage(error: unknown, t: I18n['t']): string {
  if (!(error instanceof NetworkError)) return t('foodError.unknown');
  switch (error.kind) {
    case 'offline':
      return t('foodError.offline');
    case 'timeout':
      return t('foodError.timeout');
    case 'parse':
      return t('foodError.parse');
    case 'http':
      if (error.status === 429) return t('foodError.rateLimit');
      if ((error.status ?? 0) >= 500) return t('foodError.unavailable');
      return t('foodError.http', { status: String(error.status) });
  }
}

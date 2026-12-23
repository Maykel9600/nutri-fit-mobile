import { z } from 'zod';

import { LOCALES } from '@/i18n/i18n';
import { ACCENTS } from '@/ui/theme/tokens';

export const THEME_MODES = ['system', 'light', 'dark'] as const;

/** Descanso tras cada serie, en segundos; 0 lo desactiva. */
export const REST_OPTIONS = [0, 60, 90, 120, 180] as const;

export const settingsSchema = z.object({
  locale: z.enum(LOCALES),
  theme: z.enum(THEME_MODES),
  accent: z.enum(ACCENTS),
  restSec: z.literal(REST_OPTIONS),
});

export type Settings = z.infer<typeof settingsSchema>;
export type ThemeMode = Settings['theme'];

/** Primer idioma del sistema que la app habla; si no hay ninguno, inglés. */
export function detectLocale(languages: readonly (string | null | undefined)[]): Settings['locale'] {
  for (const l of languages) {
    const match = LOCALES.find((x) => x === l?.toLowerCase().split('-')[0]);
    if (match) return match;
  }
  return 'en';
}

/**
 * Lee lo guardado campo a campo: un valor corrupto o de otra versión no arrastra a los demás.
 * El idioma solo está guardado si el usuario lo eligió; si no, sigue al sistema en cada arranque.
 */
export function readSettings(json: string | null, systemLocale: Settings['locale']): Settings {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(json ?? '{}');
    if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>;
  } catch {
    // Se usan los valores por defecto.
  }
  const { locale, theme, accent, restSec } = settingsSchema.shape;
  return {
    locale: locale.catch(systemLocale).parse(raw.locale),
    theme: theme.catch('system').parse(raw.theme),
    accent: accent.catch('green').parse(raw.accent),
    restSec: restSec.catch(90).parse(raw.restSec),
  };
}

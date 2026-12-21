import { useSettings } from '@/state/settings';

import { getI18n, type I18n } from './i18n';

/** Textos y formatos en el idioma elegido; al cambiarlo, se vuelve a pintar lo que lo usa. */
export const useI18n = (): I18n => getI18n(useSettings((s) => s.locale));

/**
 * Design tokens: la única fuente de colores de la app. Un tema es una base (clara u oscura) más un
 * acento. `tokens.test.ts` comprueba el contraste WCAG AA de todas las combinaciones.
 */
export type Scheme = 'light' | 'dark';

export const ACCENTS = ['green', 'blue', 'violet', 'orange', 'pink'] as const;
export type Accent = (typeof ACCENTS)[number];

interface BaseColors {
  bg: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  danger: string;
  warning: string;
  warningSoft: string;
  protein: string;
  carbs: string;
  fat: string;
}

interface AccentColors {
  primary: string;
  /** Texto e iconos sobre `primary`. */
  onPrimary: string;
  primarySoft: string;
}

export type Colors = BaseColors & AccentColors;

const BASE: Record<Scheme, BaseColors> = {
  dark: {
    bg: '#0F1115',
    card: '#181B22',
    border: '#262A33',
    text: '#F2F4F7',
    muted: '#98A2B3',
    danger: '#F87171',
    warning: '#FBBF24',
    warningSoft: '#2A2414',
    protein: '#60A5FA',
    carbs: '#FBBF24',
    fat: '#F472B6',
  },
  light: {
    bg: '#F4F6F8',
    card: '#FFFFFF',
    border: '#D5DAE1',
    text: '#14181F',
    muted: '#566070',
    danger: '#B91C1C',
    warning: '#8A5200',
    warningSoft: '#FDF3DC',
    protein: '#1D5FD1',
    carbs: '#8F5600',
    fat: '#B91C66',
  },
};

const ACCENT: Record<Scheme, Record<Accent, AccentColors>> = {
  dark: {
    green: { primary: '#4ADE80', onPrimary: '#0F1115', primarySoft: '#1C2A22' },
    blue: { primary: '#7CB8FF', onPrimary: '#0F1115', primarySoft: '#1A2636' },
    violet: { primary: '#B79CFF', onPrimary: '#0F1115', primarySoft: '#241F36' },
    orange: { primary: '#FF9F5A', onPrimary: '#0F1115', primarySoft: '#32231A' },
    pink: { primary: '#FF8AB8', onPrimary: '#0F1115', primarySoft: '#33202A' },
  },
  light: {
    green: { primary: '#166534', onPrimary: '#FFFFFF', primarySoft: '#E3F4E9' },
    blue: { primary: '#1D4ED8', onPrimary: '#FFFFFF', primarySoft: '#E4ECFD' },
    violet: { primary: '#6D28D9', onPrimary: '#FFFFFF', primarySoft: '#EEE7FC' },
    orange: { primary: '#A63D0B', onPrimary: '#FFFFFF', primarySoft: '#FCEBE1' },
    pink: { primary: '#A8175A', onPrimary: '#FFFFFF', primarySoft: '#FCE6EF' },
  },
};

const cache = new Map<string, Colors>();

/** Siempre el mismo objeto para la misma combinación: los estilos se calculan una vez por tema. */
export function getColors(scheme: Scheme, accent: Accent): Colors {
  const key = `${scheme}/${accent}`;
  let colors = cache.get(key);
  if (!colors) cache.set(key, (colors = { ...BASE[scheme], ...ACCENT[scheme][accent] }));
  return colors;
}

export const spacing = (n: number) => n * 4;
export const radius = 12;

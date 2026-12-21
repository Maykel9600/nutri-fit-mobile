import { describe, expect, it } from '@jest/globals';

import { ACCENTS, type Colors, getColors, type Scheme } from './tokens';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Pares texto/fondo que la app usa de verdad. */
const PAIRS: [keyof Colors, keyof Colors][] = [
  ...(['text', 'muted', 'primary', 'danger', 'warning', 'protein', 'carbs', 'fat'] as const).flatMap(
    (fg): [keyof Colors, keyof Colors][] => [
      [fg, 'bg'],
      [fg, 'card'],
    ],
  ),
  ['onPrimary', 'primary'],
  ['primary', 'primarySoft'],
  ['text', 'primarySoft'],
  ['muted', 'primarySoft'],
  ['warning', 'warningSoft'],
  ['text', 'warningSoft'],
];

describe('contraste WCAG AA (≥ 4,5:1)', () => {
  const themes = (['light', 'dark'] as Scheme[]).flatMap((s) => ACCENTS.map((a) => [s, a] as const));
  it.each(themes)('%s / %s', (scheme, accent) => {
    const c = getColors(scheme, accent);
    const low = PAIRS.map(([fg, bg]) => ({ pair: `${fg}/${bg}`, ratio: contrast(c[fg], c[bg]) })).filter((p) => p.ratio < 4.5);
    expect(low).toEqual([]);
  });

  it('devuelve el mismo objeto para el mismo tema', () => {
    expect(getColors('dark', 'blue')).toBe(getColors('dark', 'blue'));
  });
});

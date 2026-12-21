import { StyleSheet, useColorScheme } from 'react-native';

import { useSettings } from '@/state/settings';

import { type Colors, getColors, type Scheme } from './tokens';

export { type Accent, ACCENTS, type Colors, getColors, radius, type Scheme, spacing } from './tokens';

export function useTheme(): { colors: Colors; scheme: Scheme } {
  const mode = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const system = useColorScheme();
  const scheme: Scheme = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  return { colors: getColors(scheme, accent), scheme };
}

type StylesInput = Parameters<typeof StyleSheet.create>[0];

/** `StyleSheet.create` que depende del tema: devuelve un hook con los estilos ya calculados. */
export function createStyles<S extends StylesInput>(factory: (colors: Colors) => S & StylesInput) {
  const cache = new WeakMap<Colors, Readonly<S>>();
  return function useStyles(): Readonly<S> {
    const { colors } = useTheme();
    let styles = cache.get(colors);
    if (!styles) cache.set(colors, (styles = StyleSheet.create<S>(factory(colors))));
    return styles;
  };
}

import { getLocales } from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';
import { create } from 'zustand';

import { detectLocale, readSettings, type Settings, type ThemeMode } from './settingsSchema';

export type { Settings, ThemeMode } from './settingsSchema';

const KEY = 'settings';

/**
 * Lectura SÍNCRONA al cargar el módulo: el primer render ya usa el idioma y el tema elegidos,
 * así que no hay parpadeo ni pantalla intermedia.
 */
function readStored(): string | null {
  try {
    return Storage.getItemSync(KEY);
  } catch {
    return null; // sin almacenamiento la app funciona con los valores del sistema
  }
}

const stored = readStored();

/** Teclado, alertas y selectores nativos siguen el tema de la app y no solo el del sistema. */
const applyNative = (theme: ThemeMode) => Appearance.setColorScheme(theme === 'system' ? 'auto' : theme);

interface SettingsState extends Settings {
  update: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsState>((set) => {
  const initial = readSettings(stored, detectLocale(getLocales().map((l) => l.languageCode)));
  if (initial.theme !== 'system') applyNative(initial.theme);
  return {
    ...initial,
    update: (patch) => {
      set(patch);
      if (patch.theme) applyNative(patch.theme);
      try {
        const previous = JSON.parse(readStored() ?? '{}') as Partial<Settings>;
        Storage.setItemSync(KEY, JSON.stringify({ ...previous, ...patch }));
      } catch (error) {
        console.warn('No se pudieron guardar los ajustes', error);
      }
    },
  };
});

import { describe, expect, it } from '@jest/globals';

import { detectLocale, readSettings } from './settingsSchema';

describe('detectLocale', () => {
  it('usa el primer idioma del sistema que la app habla', () => {
    expect(detectLocale(['es-MX'])).toBe('es');
    expect(detectLocale(['fr', 'es'])).toBe('es');
    expect(detectLocale(['en', 'es'])).toBe('en');
    expect(detectLocale(['de', null])).toBe('en');
    expect(detectLocale([])).toBe('en');
  });
});

describe('readSettings', () => {
  it('sin nada guardado sigue al sistema', () => {
    expect(readSettings(null, 'es')).toEqual({ locale: 'es', theme: 'system', accent: 'green', restSec: 90 });
  });
  it('lo elegido por el usuario gana al sistema', () => {
    expect(readSettings('{"locale":"en","theme":"light","accent":"pink"}', 'es')).toEqual({
      locale: 'en',
      theme: 'light',
      accent: 'pink',
      restSec: 90,
    });
  });
  it('un valor dañado no arrastra a los demás', () => {
    expect(readSettings('{"theme":"dark","accent":"beige"}', 'es')).toEqual({ locale: 'es', theme: 'dark', accent: 'green', restSec: 90 });
    expect(readSettings('{rota', 'en')).toEqual({ locale: 'en', theme: 'system', accent: 'green', restSec: 90 });
    expect(readSettings('{"restSec":77}', 'es').restSec).toBe(90);
    expect(readSettings('{"restSec":0}', 'es').restSec).toBe(0);
    expect(readSettings('null', 'en').accent).toBe('green');
  });
});

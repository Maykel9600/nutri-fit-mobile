import { describe, expect, it } from '@jest/globals';

import { nutrientsForGrams } from './portion';
import { isBarcode, isSearchable, normalizeQuery } from './query';

describe('normalizeQuery', () => {
  it('pasa a minúsculas y compacta espacios', () => {
    expect(normalizeQuery('  Yogur   GRIEGO ')).toBe('yogur griego');
  });

  it('elimina el separador de la clave de caché', () => {
    expect(normalizeQuery('pan|integral')).toBe('pan integral');
  });
});

describe('isBarcode / isSearchable', () => {
  it('reconoce EAN-13 y EAN-8', () => {
    expect(isBarcode('3017624010701')).toBe(true);
    expect(isBarcode('18429350')).toBe(true);
  });

  it('rechaza texto y números cortos', () => {
    expect(isBarcode('yogur')).toBe(false);
    expect(isBarcode('1234')).toBe(false);
  });

  it('exige 3 caracteres salvo que sea un código de barras', () => {
    expect(isSearchable('pa')).toBe(false);
    expect(isSearchable('pan')).toBe(true);
    expect(isSearchable('18429350')).toBe(true);
  });
});

describe('nutrientsForGrams', () => {
  it('escala los valores por 100 g', () => {
    expect(nutrientsForGrams({ kcal: 98, proteinG: 4.6, carbsG: 3.2, fatG: 8 }, 150)).toEqual({
      kcal: 147,
      proteinG: 6.9,
      carbsG: 4.8,
      fatG: 12,
    });
  });

  it('no devuelve negativos', () => {
    expect(nutrientsForGrams({ kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 }, -5).kcal).toBe(0);
  });
});

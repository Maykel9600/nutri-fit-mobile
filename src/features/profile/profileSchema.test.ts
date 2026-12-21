import { describe, expect, it } from '@jest/globals';
import { getI18n } from '@/i18n/i18n';

import { EMPTY_FORM, profileToFormValues, validateProfileForm } from './profileSchema';

const valid = { ...EMPTY_FORM, age: '30', heightCm: '180', weightKg: '80,5' };

describe('validateProfileForm', () => {
  it('acepta datos válidos y coma decimal', () => {
    const r = validateProfileForm(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.weightKg).toBe(80.5);
  });

  it('marca campos vacíos como obligatorios', () => {
    const r = validateProfileForm(EMPTY_FORM);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.age).toEqual({ key: 'error.required' });
      expect(r.errors.heightCm).toEqual({ key: 'error.required' });
      expect(r.errors.weightKg).toEqual({ key: 'error.required' });
    }
  });

  it('rechaza texto, decimales en la edad y valores fuera de rango', () => {
    const r = validateProfileForm({ ...valid, age: '30.5', heightCm: 'abc', weightKg: '500' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.age).toEqual({ key: 'error.integer' });
      expect(r.errors.heightCm).toEqual({ key: 'error.number' });
      expect(r.errors.weightKg).toEqual({ key: 'error.range', params: { min: 35, max: 300 } });
    }
  });

  it('ida y vuelta perfil → formulario → perfil', () => {
    const r = validateProfileForm(valid);
    if (!r.ok) throw new Error('debería ser válido');
    for (const locale of ['es', 'en'] as const) {
      const { input, decimal } = getI18n(locale);
      expect(validateProfileForm(profileToFormValues(r.data, input), decimal)).toEqual(r);
    }
  });
});

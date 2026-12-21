import { describe, expect, it } from '@jest/globals';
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
      expect(r.errors.age).toBe('Edad: campo obligatorio');
      expect(r.errors.heightCm).toBe('Altura: campo obligatorio');
      expect(r.errors.weightKg).toBe('Peso: campo obligatorio');
    }
  });

  it('rechaza texto, decimales en la edad y valores fuera de rango', () => {
    const r = validateProfileForm({ ...valid, age: '30.5', heightCm: 'abc', weightKg: '500' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.age).toBe('Edad: debe ser un número entero');
      expect(r.errors.heightCm).toBe('Altura: introduce un número');
      expect(r.errors.weightKg).toBe('Peso: debe estar entre 35 y 300');
    }
  });

  it('ida y vuelta perfil → formulario → perfil', () => {
    const r = validateProfileForm(valid);
    if (!r.ok) throw new Error('debería ser válido');
    const again = validateProfileForm(profileToFormValues(r.data));
    expect(again).toEqual(r);
  });
});

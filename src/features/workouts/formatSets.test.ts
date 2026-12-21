import { describe, expect, it } from '@jest/globals';

import { getI18n } from '@/i18n/i18n';

import { formatSet, formatSetsCompact } from './formatSets';
import { sessionDisplayName } from './sessionName';

const es = getI18n('es');
const en = getI18n('en');
const set = (reps: number, weightKg: number) => ({ reps, weightKg });

describe('series', () => {
  it('formatea en el idioma elegido', () => {
    expect(formatSet(set(8, 62.5), es)).toBe('62,5 kg × 8');
    expect(formatSet(set(8, 62.5), en)).toBe('62.5 kg × 8');
    expect(formatSet(set(12, 0), es)).toBe('12 reps');
    expect(formatSetsCompact([set(8, 60), set(8, 60), set(8, 60)], es)).toBe('3 × 8 · 60 kg');
    expect(formatSetsCompact([set(8, 60), set(6, 62.5)], es)).toBe('60×8, 62,5×6');
  });
});

describe('título de la sesión', () => {
  it('usa el nombre del usuario o los grupos musculares', () => {
    expect(sessionDisplayName({ name: ' Pecho A ', muscleGroups: ['legs'] }, en.t)).toBe('Pecho A');
    expect(sessionDisplayName({ name: '', muscleGroups: ['chest', 'arms', 'chest'] }, es.t)).toBe('Pecho · Brazos');
    expect(sessionDisplayName({ name: '', muscleGroups: ['chest', 'arms'] }, en.t)).toBe('Chest · Arms');
    expect(sessionDisplayName({ name: '', muscleGroups: ['chest', 'back', 'legs', 'shoulders'] }, es.t)).toBe('Cuerpo completo');
    expect(sessionDisplayName({ name: '' }, es.t)).toBe('Entreno');
  });
});

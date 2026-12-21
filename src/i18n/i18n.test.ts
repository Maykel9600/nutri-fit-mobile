import { describe, expect, it } from '@jest/globals';

import { en } from './en';
import { es, type MessageKey } from './es';
import { getI18n } from './i18n';

const esI = getI18n('es');
const enI = getI18n('en');
const params = (text: string) => [...new Set([...text.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();

describe('diccionarios', () => {
  it('tienen las mismas claves, sin textos vacíos y con los mismos datos', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const key of Object.keys(es) as MessageKey[]) {
      expect([key, en[key].trim().length > 0]).toEqual([key, true]);
      expect([key, params(en[key])]).toEqual([key, params(es[key])]);
    }
  });
});

describe('textos', () => {
  it('inserta datos, formatea números y elige el plural', () => {
    expect(esI.t('common.nDays', { n: 1 })).toBe('1 día');
    expect(esI.t('common.nDays', { n: 3 })).toBe('3 días');
    expect(esI.t('today.avgKcal', { kcal: 2450 })).toBe('media 2.450 kcal');
    expect(enI.t('today.avgKcal', { kcal: 2450 })).toBe('avg 2,450 kcal');
    expect(enI.t('diary.copied', { n: 1 })).toBe('1 entry copied');
  });
  it('un dato con llaves no se interpreta', () => {
    expect(esI.t('search.noResults', { query: '{n}' })).toBe('Sin resultados para «{n}».');
  });
});

describe('números y unidades', () => {
  it('siguen el idioma', () => {
    expect([esI.num(1234.56), enI.num(1234.56)]).toEqual(['1.234,6', '1,234.6']);
    expect([esI.int(999.6), enI.int(1234567)]).toEqual(['1.000', '1,234,567']);
    expect([esI.input(1234.5), enI.input(1234.5)]).toEqual(['1234,5', '1234.5']);
    expect(esI.num(-0.01)).toBe('0');
    expect(esI.num(-2.5)).toBe('-2,5');
  });
  it('cantidades con su unidad', () => {
    expect(esI.amount(1, 'serving')).toBe('1 ración');
    expect(esI.amount(1.5, 'serving')).toBe('1,5 raciones');
    expect(enI.amount(2, 'scoop')).toBe('2 scoops');
    expect(enI.amount(250, 'ml')).toBe('250 ml');
  });
});

describe('fechas', () => {
  const today = '2026-12-21';
  it('días', () => {
    expect(esI.day(today, today)).toBe('Hoy');
    expect(esI.day('2026-12-20', today)).toBe('Ayer');
    expect(esI.day('2026-12-22', today)).toBe('Mañana');
    expect(esI.dayInline('2026-12-17', today)).toBe('jueves, 17 dic');
    expect(esI.dayInline('2025-12-17', today)).toBe('miércoles, 17 dic 2025');
    expect(enI.day('2026-12-17', today)).toBe('Thursday, 17 Dec');
    expect([esI.dayShort('2026-12-20', today), enI.dayShort('2026-12-14', today)]).toEqual(['Ayer', '14 Dec']);
  });
  it('rango de semana', () => {
    expect(esI.weekRange('2026-12-14')).toBe('14–20 dic');
    expect(esI.weekRange('2026-11-30')).toBe('30 nov – 6 dic');
    expect(esI.weekRange('2026-12-28')).toBe('28 dic 2026 – 3 ene 2027');
  });
});

describe('contenido del catálogo', () => {
  it('traduce lo que trae la app y respeta lo que escribe el usuario', () => {
    expect(enI.exerciseName('ex-bench', 'Press banca')).toBe('Bench press');
    expect(enI.exerciseName('ex-custom-1', 'Mi ejercicio')).toBe('Mi ejercicio');
    expect(enI.habitLabel({ id: 'water', label: 'Agua' })).toBe('Water');
    expect(enI.habitUnit({ id: 'steps', unit: 'pasos' })).toBe('steps');
    expect(enI.foodName({ id: 'custom:builtin-water', name: 'Agua' })).toBe('Water');
  });
});

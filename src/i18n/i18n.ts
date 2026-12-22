import { addDays, fromDateKey } from '@/domain/diary/dates';
import type { AmountUnit, Food } from '@/domain/foods/types';
import type { Msg } from '@/domain/message';
import type { DecimalSeparator } from '@/domain/numbers';

import { en } from './en';
import { es, type MessageKey } from './es';

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { es, en };

const WEEKDAYS: Record<Locale, string[]> = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
const MONTHS: Record<Locale, string[]> = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
/** Iniciales con el domingo en la posición 0, como `Date.getDay()`. */
const INITIALS: Record<Locale, string[]> = {
  es: ['D', 'L', 'M', 'X', 'J', 'V', 'S'],
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
};

/** «{n}» inserta un valor; «{n#día|días}» elige la palabra según el valor de n. */
const TOKEN = /\{(\w+)(?:#([^|}]*)\|([^}]*))?\}/g;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface I18n {
  locale: Locale;
  decimal: DecimalSeparator;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  /** Traduce un mensaje que viene del dominio. */
  m: (message: Msg) => string;
  /** Número con separador de miles y hasta `max` decimales (1 por defecto). */
  num: (n: number, max?: number) => string;
  int: (n: number) => string;
  /** Número para precargar un campo editable: sin separador de miles. */
  input: (n: number, max?: number) => string;
  /** «Hoy», «Lunes, 21 dic» / «Today», «Monday, 21 Dec». */
  day: (dateKey: string, today: string) => string;
  /** Igual, para usar en mitad de una frase. */
  dayInline: (dateKey: string, today: string) => string;
  /** «Ayer», «14 dic»: para etiquetas pequeñas. */
  dayShort: (dateKey: string, today: string) => string;
  dayInitial: (dateKey: string) => string;
  weekRange: (start: string) => string;
  /** «100 g», «2 scoops», «1,5 raciones». */
  amount: (amount: number, unit: AmountUnit) => string;
  unit: (unit: AmountUnit, amount?: number) => string;
  foodName: (food: Pick<Food, 'id' | 'name'>) => string;
  exerciseName: (id: string, name: string) => string;
  habitLabel: (habit: { id: string; label: string }) => string;
  habitUnit: (habit: { id: string; unit?: string }) => string;
}

function build(locale: Locale): I18n {
  const dict = DICTIONARIES[locale];
  const decimal: DecimalSeparator = locale === 'es' ? ',' : '.';
  const thousands = locale === 'es' ? '.' : ',';

  // Formato propio en lugar de Intl: idéntico en Hermes (Android), JSC y los tests.
  const input = (n: number, max = 2) => {
    const f = 10 ** max;
    const s = String(Math.abs(Math.round((n + Number.EPSILON) * f) / f)).replace('.', decimal);
    return n < 0 && s !== '0' ? `-${s}` : s;
  };
  const num = (n: number, max = 1) => {
    const [whole, fraction] = input(n, max).split(decimal);
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return fraction ? `${grouped}${decimal}${fraction}` : grouped;
  };

  const t: I18n['t'] = (key, params = {}) =>
    dict[key].replace(TOKEN, (token, name: string, one?: string, many?: string) => {
      const v = params[name];
      if (v === undefined) return token;
      if (one !== undefined && many !== undefined) return v === 1 ? one : many;
      return typeof v === 'number' ? num(v, 2) : v;
    });

  const lookup = (key: string, fallback: string) => (key in dict ? dict[key as MessageKey] : fallback);

  const dayInline: I18n['dayInline'] = (key, today) => {
    if (key === today) return t('day.today');
    if (key === addDays(today, -1)) return t('day.yesterday');
    if (key === addDays(today, 1)) return t('day.tomorrow');
    const d = fromDateKey(key);
    const label = `${WEEKDAYS[locale][d.getDay()]}, ${d.getDate()} ${MONTHS[locale][d.getMonth()]}`;
    return d.getFullYear() === fromDateKey(today).getFullYear() ? label : `${label} ${d.getFullYear()}`;
  };

  const unit: I18n['unit'] = (u, amount = 1) => (u === 'g' || u === 'ml' ? u : t(`unit.${u}`, { n: amount }));

  return {
    locale,
    decimal,
    t,
    m: ({ key, params }) => t(key, params),
    num,
    int: (n) => num(n, 0),
    input,
    dayInline,
    day: (key, today) => capitalize(dayInline(key, today)),
    dayShort: (key, today) => {
      if (key === today || key === addDays(today, -1)) return capitalize(dayInline(key, today));
      const d = fromDateKey(key);
      return `${d.getDate()} ${MONTHS[locale][d.getMonth()]}`;
    },
    dayInitial: (key) => INITIALS[locale][fromDateKey(key).getDay()],
    weekRange: (start) => {
      const a = fromDateKey(start);
      const b = fromDateKey(addDays(start, 6));
      const month = (d: Date) => MONTHS[locale][d.getMonth()];
      if (a.getFullYear() !== b.getFullYear()) {
        return `${a.getDate()} ${month(a)} ${a.getFullYear()} – ${b.getDate()} ${month(b)} ${b.getFullYear()}`;
      }
      if (a.getMonth() !== b.getMonth()) return `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`;
      return `${a.getDate()}–${b.getDate()} ${month(a)}`;
    },
    unit,
    amount: (amount, u) => `${num(amount, 2)} ${unit(u, amount)}`,
    foodName: (f) =>
      f.id === 'custom:builtin-water' ? t('food.water') : lookup(f.id.replace(/^custom:builtin-/, 'basic.'), f.name),
    // Los del catálogo se traducen por id; los creados por el usuario se muestran como los escribió.
    exerciseName: (id, name) => lookup(`exercise.${id}`, name),
    habitLabel: (h) => lookup(`habit.${h.id}`, h.label),
    habitUnit: (h) => lookup(`habit.${h.id}.unit`, h.unit ?? ''),
  };
}

const INSTANCES: Record<Locale, I18n> = { es: build('es'), en: build('en') };

export const getI18n = (locale: Locale): I18n => INSTANCES[locale];

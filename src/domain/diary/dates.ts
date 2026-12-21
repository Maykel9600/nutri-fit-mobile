const pad = (n: number) => String(n).padStart(2, '0');

/** Clave de día en hora LOCAL (no UTC: a las 00:30 en España sigue siendo "hoy"). */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDateKey(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  return toDateKey(fromDateKey(v)) === v; // rechaza 2026-02-30
}

/** Mediodía local: evita saltos de día con los cambios de horario. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: string, days: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "Hoy", "Ayer", "Mañana" o "lunes, 21 dic". Sin depender de Intl (no siempre completo en Android). */
export function formatDayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return 'Hoy';
  if (key === addDays(todayKey, -1)) return 'Ayer';
  if (key === addDays(todayKey, 1)) return 'Mañana';
  const d = fromDateKey(key);
  const label = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === fromDateKey(todayKey).getFullYear() ? label : `${label} ${d.getFullYear()}`;
}

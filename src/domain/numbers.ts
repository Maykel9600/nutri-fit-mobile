export type DecimalSeparator = ',' | '.';

export const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Número escrito por el usuario. Acepta coma o punto decimal en cualquier idioma, y trata el otro
 * símbolo como separador de miles solo si agrupa de tres en tres («1.500» en español, «1,500» en inglés).
 */
export function parseDecimal(raw: string, decimal: DecimalSeparator = ','): number | null {
  let s = raw.trim();
  const grouped = decimal === ',' ? /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/ : /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/;
  if (grouped.test(s)) s = s.split(decimal === ',' ? '.' : ',').join('');
  s = s.replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

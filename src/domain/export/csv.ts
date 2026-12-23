/** CSV para hojas de cálculo. En español, Excel espera «;» y coma decimal. */
import type { DecimalSeparator } from '@/domain/numbers';

export type Cell = string | number | undefined;

function cell(value: Cell, separator: string, decimal: DecimalSeparator): string {
  if (value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', decimal);
  // Un nombre que empiece por = + - @ se ejecutaría como fórmula al abrir el archivo.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return safe.includes(separator) || /["\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: readonly (readonly Cell[])[], decimal: DecimalSeparator): string {
  const separator = decimal === ',' ? ';' : ',';
  const lines = rows.map((r) => r.map((c) => cell(c, separator, decimal)).join(separator));
  // La marca BOM hace que Excel lea bien las tildes.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

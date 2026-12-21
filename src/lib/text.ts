/**
 * Mayúscula solo en la primera letra («sábado, 19 dic» → «Sábado, 19 dic»).
 * `textTransform: 'capitalize'` pondría en mayúscula cada palabra («19 Dic»).
 */
export function capitalizeFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

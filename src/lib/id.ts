/** Id único local (no criptográfico): tiempo + aleatorio, ordenable por creación. */
export function createId(prefix = ''): string {
  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${prefix}${time}-${rand}`;
}

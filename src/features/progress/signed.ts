/** «−0,4» o «+0,2»: con signo siempre, para que un ritmo se lea como cambio. */
export const signed = (n: number, num: (n: number, max?: number) => string) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n), 2)}`;

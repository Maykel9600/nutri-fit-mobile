import { expect, it } from '@jest/globals';

import { toCsv } from './csv';

const body = (rows: Parameters<typeof toCsv>[0], d: ',' | '.' = ',') => toCsv(rows, d).slice(1);

it('usa el separador que espera cada idioma', () => {
  expect(body([['a', 1.5, undefined, 2]])).toBe('a;1,5;;2\r\n');
  expect(body([['a', 1.5]], '.')).toBe('a,1.5\r\n');
  expect(toCsv([['a']], ',').charCodeAt(0)).toBe(0xfeff);
});
it('protege comillas, separadores y fórmulas', () => {
  expect(body([['di "hola"; ya', '=HYPERLINK("x")', '-2+3', '@x']])).toBe(`"di ""hola""; ya";"'=HYPERLINK(""x"")";'-2+3;'@x\r\n`);
  expect(body([[-2]])).toBe('-2\r\n');
});

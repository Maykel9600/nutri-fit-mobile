import { expect, it } from '@jest/globals';

import { canFast, fastProgress, formatDuration } from './fasting';

const fast = { id: 'f', startedAt: '2026-12-22T20:00:00.000Z', targetHours: 12 };
const at = (iso: string) => fastProgress(fast, new Date(iso));

it('mide el ayuno en curso', () => {
  expect(at('2026-12-23T02:00:00Z')).toMatchObject({ minutes: 360, ratio: 0.5, reached: false, tooLong: false });
  expect(at('2026-12-23T08:00:00Z')).toMatchObject({ ratio: 1, reached: true, tooLong: false });
  expect(at('2026-12-23T08:00:00Z').endsAt.toISOString()).toBe('2026-12-23T08:00:00.000Z');
  expect(at('2026-12-23T20:00:00Z').tooLong).toBe(true);
});
it('un ayuno terminado no sigue contando y un reloj atrasado no da negativos', () => {
  expect(fastProgress({ ...fast, endedAt: '2026-12-23T07:30:00Z' }, new Date('2027-01-01')).minutes).toBe(690);
  expect(at('2026-12-22T19:00:00Z').minutes).toBe(0);
});
it('no se ofrece a menores', () => expect([17, 18].map(canFast)).toEqual([false, true]));
it('formatea la duración', () => expect([5, 60, 754].map(formatDuration)).toEqual(['5 min', '1 h', '12 h 34 min']));

import { expect, it } from '@jest/globals';

import appConfig from '../../app.config';
import { version } from '../../package.json';
import { APP_VERSION } from './env';

it('la versión coincide en package.json, app.config.ts y la app', () => {
  expect(APP_VERSION).toBe(version);
  expect(appConfig.version).toBe(version);
});

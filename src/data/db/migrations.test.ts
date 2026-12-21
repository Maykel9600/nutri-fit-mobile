import { describe, expect, it } from '@jest/globals';
import { migrate, MIGRATIONS, type MigratableDb } from './migrations';

function fakeDb(startVersion: number) {
  let version = startVersion;
  const executed: string[] = [];
  const db: MigratableDb = {
    async getFirstAsync<T>() {
      return { user_version: version } as T;
    },
    async execAsync(sql: string) {
      const m = sql.match(/PRAGMA user_version = (\d+)/);
      if (m) version = Number(m[1]);
      else executed.push(sql);
    },
    async withTransactionAsync(task) {
      await task();
    },
  };
  return { db, executed, getVersion: () => version };
}

describe('migrate', () => {
  it('aplica todas las migraciones en una DB nueva', async () => {
    const { db, executed, getVersion } = fakeDb(0);
    await migrate(db);
    expect(executed).toHaveLength(MIGRATIONS.length);
    expect(getVersion()).toBe(MIGRATIONS.length);
  });

  it('no repite migraciones ya aplicadas', async () => {
    const { db, executed } = fakeDb(MIGRATIONS.length);
    await migrate(db);
    expect(executed).toHaveLength(0);
  });
});

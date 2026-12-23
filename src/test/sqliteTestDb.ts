/// <reference types="node" />
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** SQLite de verdad en memoria con la parte de la API de `expo-sqlite` que usan los repositorios. */
export function openTestDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  return {
    execAsync: async (sql: string) => db.exec(sql),
    getFirstAsync: async <T>(sql: string, params: SQLInputValue[] = []) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, params: SQLInputValue[] = []) => db.prepare(sql).all(...params) as T[],
    runAsync: async (sql: string, params: SQLInputValue[] = []) => ({
      changes: Number(db.prepare(sql).run(...params).changes),
    }),
    withTransactionAsync: async (task: () => Promise<void>) => {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export type TestDb = ReturnType<typeof openTestDb>;

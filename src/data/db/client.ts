import * as SQLite from 'expo-sqlite';

import { migrate } from './migrations';

const DB_NAME = 'nutrifit.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Singleton perezoso: abre la DB, activa claves foráneas y aplica migraciones pendientes. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      return db;
    })().catch((error: unknown) => {
      dbPromise = null; // permite reintentar desde la UI
      throw error;
    });
  }
  return dbPromise;
}

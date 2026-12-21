import * as SQLite from 'expo-sqlite';

import { migrate } from './migrations';

const DB_NAME = 'nutrifit.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Copia física de la base antes de migrarla (`nutrifit-backup-v4.db`, junto a la original).
 * Si la copia falla no se bloquea la app: cada migración es una transacción y, si algo va mal,
 * la base se queda exactamente como estaba.
 */
async function backupBeforeUpgrade(db: SQLite.SQLiteDatabase, fromVersion: number): Promise<void> {
  try {
    const backup = await SQLite.openDatabaseAsync(`nutrifit-backup-v${fromVersion}.db`, { useNewConnection: true });
    try {
      await SQLite.backupDatabaseAsync({ sourceDatabase: db, destDatabase: backup });
    } finally {
      await backup.closeAsync();
    }
  } catch (error) {
    console.warn('No se pudo crear la copia previa a la migración', error);
  }
}

/** Singleton perezoso: abre la DB, activa claves foráneas y aplica migraciones pendientes. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db, { beforeUpgrade: (from) => backupBeforeUpgrade(db, from) });
      return db;
    })().catch((error: unknown) => {
      dbPromise = null; // permite reintentar desde la UI
      throw error;
    });
  }
  return dbPromise;
}

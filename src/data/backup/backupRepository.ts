import { z } from 'zod';

import { getDb } from '@/data/db/client';
import { SCHEMA_VERSION } from '@/data/db/migrations';
import { APP_VERSION } from '@/lib/env';

/** Orden de inserción: primero las tablas a las que apuntan las claves foráneas. */
export const BACKUP_TABLES = [
  'profile',
  'foods',
  'recipes',
  'recipe_ingredients',
  'meal_entries',
  'exercises',
  'routines',
  'routine_exercises',
  'workout_sessions',
  'workout_sets',
  'habits',
  'habit_logs',
  'diet_prefs',
  'diet_plan_meals',
  'diet_plan_items',
  'body_logs',
  'fasts',
  'shopping_items',
] as const;
type BackupTable = (typeof BACKUP_TABLES)[number];

/** La primera versión con exportación usa el esquema 5. */
const MIN_SCHEMA = 5;

/** Tablas posteriores al esquema 5: una copia más antigua no las trae y se restauran vacías. */
const ADDED_LATER: readonly BackupTable[] = [
  // v6
  'diet_prefs',
  'diet_plan_meals',
  'diet_plan_items',
  // v7
  'body_logs',
  'routines',
  'routine_exercises',
  'fasts',
  'shopping_items',
];

const cell = z.union([z.string(), z.number(), z.null()]);
const row = z.record(z.string(), cell);

const backupSchema = z.object({
  app: z.literal('nutrifit'),
  schemaVersion: z.number().int().min(MIN_SCHEMA),
  appVersion: z.string(),
  exportedAt: z.string(),
  /** Idioma, tema y acento; opcional y validado aparte. */
  settings: z.unknown().optional(),
  tables: z.preprocess(
    (tables) =>
      tables && typeof tables === 'object' ? { ...Object.fromEntries(ADDED_LATER.map((t) => [t, []])), ...tables } : tables,
    z.object(Object.fromEntries(BACKUP_TABLES.map((t) => [t, z.array(row)])) as Record<BackupTable, z.ZodArray<typeof row>>),
  ),
});

export type Backup = z.infer<typeof backupSchema>;

export type BackupErrorCode = 'invalid' | 'newer' | 'write';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

/** Valida el archivo sin tocar la base de datos. */
export function parseBackup(json: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError('invalid', 'not JSON');
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) throw new BackupError('invalid', parsed.error.message);
  if (parsed.data.schemaVersion > SCHEMA_VERSION) throw new BackupError('newer', `schema ${parsed.data.schemaVersion}`);
  return parsed.data;
}

export interface BackupSummary {
  meals: number;
  recipes: number;
  workouts: number;
}

export const summarizeBackup = (b: Backup): BackupSummary => ({
  meals: b.tables.meal_entries.length,
  recipes: b.tables.recipes.length,
  workouts: b.tables.workout_sessions.length,
});

interface ColumnInfo {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

export const backupRepository = {
  /** Todos los datos del usuario. Los alimentos de la API que nunca se usaron se omiten: son caché. */
  async exportAll(): Promise<Backup> {
    const db = await getDb();
    const tables = {} as Backup['tables'];
    // En una transacción: la copia es una foto coherente aunque se guarde algo a la vez.
    await db.withTransactionAsync(async () => {
      for (const table of BACKUP_TABLES) {
        const where =
          table === 'foods'
            ? `WHERE source = 'custom' OR is_favorite = 1 OR last_used_at IS NOT NULL
                 OR id IN (SELECT food_id FROM meal_entries) OR id IN (SELECT food_id FROM recipe_ingredients)
                 OR id IN (SELECT food_id FROM diet_plan_items WHERE food_id IS NOT NULL)`
            : '';
        tables[table] = await db.getAllAsync<Record<string, string | number | null>>(
          `SELECT * FROM ${table} ${where} ORDER BY rowid`,
        );
      }
    });
    return {
      app: 'nutrifit',
      schemaVersion: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      tables,
    };
  },

  /** Sustituye todos los datos por los de la copia. Si una sola fila no es válida, no cambia nada. */
  async restore(backup: Backup): Promise<void> {
    const db = await getDb();
    try {
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM search_cache');
        for (const table of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);

        for (const table of BACKUP_TABLES) {
          const columns = await db.getAllAsync<ColumnInfo>(`PRAGMA table_info(${table})`);
          for (const data of backup.tables[table]) {
            // Solo columnas que existen de verdad: los nombres del archivo nunca llegan al SQL.
            const used = columns.filter((c) => data[c.name] !== undefined);
            for (const c of used) {
              const v = data[c.name];
              const expected = c.type === 'TEXT' ? 'string' : 'number';
              if (v !== null && typeof v !== expected) throw new Error(`${table}.${c.name}: ${typeof v}`);
            }
            await db.runAsync(
              `INSERT INTO ${table} (${used.map((c) => c.name).join(', ')}) VALUES (${used.map(() => '?').join(', ')})`,
              used.map((c) => data[c.name]),
            );
          }
        }
      });
    } catch (error) {
      throw new BackupError('write', String(error));
    }
  },
};

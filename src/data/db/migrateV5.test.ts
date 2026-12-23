import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { openTestDb, type TestDb } from '@/test/sqliteTestDb';

import { migrate, MIGRATIONS } from './migrations';

/** Base tal como la dejó la v1.0.0 (esquema 4), con datos del usuario en todas las tablas. */
async function createV4(): Promise<TestDb> {
  const db = openTestDb();
  for (const sql of MIGRATIONS.slice(0, 4)) await db.execAsync(sql);
  await db.execAsync(`
    PRAGMA user_version = 4;
    INSERT INTO foods (id, source, source_id, name, brand, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, is_favorite, last_used_at, fetched_at)
      VALUES ('off:1', 'off', '1', 'Yogur griego', 'Danone', 98, 4.6, 6.5, 6, 125, 1, '2026-12-20T08:00:00Z', '2026-12-20T08:00:00Z'),
             ('off:2', 'off', '2', 'Avena', NULL, 370, 13, 60, 7, NULL, 0, NULL, '2026-12-20T08:00:00Z');
    INSERT INTO meal_entries (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at)
      VALUES ('m1', '2026-12-20', 'breakfast', 'off:1', 'Yogur griego (Danone)', 150.5, 147, 6.9, 9.8, 9, '2026-12-20T08:00:00Z'),
             ('m2', '2026-12-21', 'snack', 'off:2', 'Avena', 40, 148, 5.2, 24, 2.8, '2026-12-21T17:00:00Z');
    INSERT INTO workout_sessions (id, date, name, started_at, finished_at, created_at)
      VALUES ('w1', '2026-12-20', '', '2026-12-20T18:00:00Z', '2026-12-20T19:00:00Z', '2026-12-20T18:00:00Z');
    INSERT INTO workout_sets (id, session_id, exercise_id, set_index, reps, weight_kg)
      VALUES ('s1', 'w1', 'ex-bench', 1, 8, 62.5);
    INSERT INTO habit_logs (date, habit_id, value) VALUES ('2026-12-20', 'water', 2500);
  `);
  return db;
}

const V4_COLUMNS = 'id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at';
const OTHER_TABLES = ['workout_sessions', 'workout_sets', 'exercises', 'habits', 'habit_logs', 'profile'];

describe('migración v4 → v5 sobre SQLite real', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await createV4();
  });

  it('conserva el diario fila a fila y el resto de tablas', async () => {
    const meals = `SELECT ${V4_COLUMNS} FROM meal_entries ORDER BY id`;
    const beforeMeals = await db.getAllAsync(meals);
    const before = await Promise.all(OTHER_TABLES.map((t) => db.getAllAsync<object>(`SELECT * FROM ${t}`)));
    expect(beforeMeals).toHaveLength(2);

    await migrate(db);

    expect(await db.getAllAsync(meals)).toEqual(beforeMeals);
    // Las versiones posteriores añaden columnas: lo que había antes sigue igual.
    const after = await Promise.all(OTHER_TABLES.map((t) => db.getAllAsync<object>(`SELECT * FROM ${t}`)));
    expect(after.map((rows) => rows.length)).toEqual(before.map((rows) => rows.length));
    after.forEach((rows, t) => rows.forEach((row, i) => expect(row).toMatchObject(before[t][i])));
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
    expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
    expect(await db.getFirstAsync('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' });
  });

  it('conserva favoritos y da a los alimentos unidades por defecto', async () => {
    await migrate(db);
    expect(
      await db.getFirstAsync(`SELECT is_favorite, serving_g, base_unit, serving_unit, archived FROM foods WHERE id = 'off:1'`),
    ).toEqual({ is_favorite: 1, serving_g: 125, base_unit: 'g', serving_unit: 'serving', archived: 0 });
  });

  it('pide la copia previa una sola vez y solo si hay algo que actualizar', async () => {
    const beforeUpgrade = jest.fn(async () => undefined);
    await migrate(db, { beforeUpgrade });
    await migrate(db, { beforeUpgrade });
    expect(beforeUpgrade.mock.calls).toEqual([[4]]);

    const fresh = jest.fn(async () => undefined);
    await migrate(openTestDb(), { beforeUpgrade: fresh });
    expect(fresh).not.toHaveBeenCalled();
  });

  it('si la migración falla, la base queda como estaba', async () => {
    await db.execAsync('CREATE TABLE recipe_ingredients (x)'); // choca a mitad de la v5
    const meals = await db.getAllAsync('SELECT * FROM meal_entries');
    await expect(migrate(db)).rejects.toThrow();
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
    expect(await db.getAllAsync('SELECT * FROM meal_entries')).toEqual(meals);
    expect(await db.getAllAsync(`SELECT name FROM sqlite_master WHERE name = 'recipes'`)).toEqual([]);
  });
});

import { expect, it } from '@jest/globals';

import { openTestDb } from '@/test/sqliteTestDb';

import { migrate, MIGRATIONS } from './migrations';

const TABLES = ['foods', 'recipes', 'meal_entries', 'profile', 'exercises', 'workout_sessions', 'workout_sets', 'diet_prefs', 'habit_logs'];

it('v6 → v7 conserva todas las filas de la 1.3.0 y solo rellena la fibra que se puede saber', async () => {
  const db = openTestDb();
  for (const sql of MIGRATIONS.slice(0, 6)) await db.execAsync(sql);
  const meal = (id: string, food: string, grams: number, kcal: number) =>
    `('${id}', '2026-12-21', 'lunch', '${food}', 'X', ${grams}, ${kcal}, 5, 20, 1, '2026-12-21T10:00:00Z')`;
  await db.execAsync(`
    PRAGMA user_version = 6;
    INSERT INTO profile VALUES (1, 'male', 30, 178, 80, 'moderate', 'cut', '2026-12-21');
    INSERT INTO foods (id, source, source_id, name, kcal_100g, fiber_100g, fetched_at) VALUES
      ('custom:lentils', 'custom', 'lentils', 'Lentejas', 116, 7.9, '2026-12-21'),
      ('custom:nofiber', 'custom', 'nofiber', 'Sin dato', 100, NULL, '2026-12-21');
    INSERT INTO meal_entries (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at) VALUES
      ${meal('same', 'custom:lentils', 200, 232)},
      ${meal('edited', 'custom:lentils', 200, 300)},
      ${meal('unknown', 'custom:nofiber', 100, 100)};
    INSERT INTO workout_sessions (id, date, name, completed, created_at) VALUES ('w1', '2026-12-20', 'Empuje', 1, '2026-12-20');
    INSERT INTO workout_sets VALUES ('s1', 'w1', 'ex-bench', 1, 8, 60);
    INSERT INTO diet_prefs (id, meals_per_day) VALUES (1, 4);
  `);
  const read = () => Promise.all(TABLES.map((t) => db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`)));
  const before = await read();
  await migrate(db);
  const after = await read();

  after.forEach((rows, t) => {
    expect(rows).toHaveLength(before[t].length);
    rows.forEach((row, i) => expect(row).toMatchObject(before[t][i]));
  });
  expect(await db.getAllAsync('SELECT id, fiber_g FROM meal_entries ORDER BY id')).toEqual([
    { id: 'edited', fiber_g: null },
    { id: 'same', fiber_g: 15.8 },
    { id: 'unknown', fiber_g: null },
  ]);
  expect(await db.getFirstAsync('SELECT measured_tdee, goal_weight_kg FROM profile')).toEqual({ measured_tdee: null, goal_weight_kg: null });
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 7 });
  expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  expect(await db.getFirstAsync('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' });
});

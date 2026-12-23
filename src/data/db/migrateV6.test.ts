import { expect, it } from '@jest/globals';

import { openTestDb } from '@/test/sqliteTestDb';

import { migrate, MIGRATIONS } from './migrations';

const TABLES = ['foods', 'recipes', 'recipe_ingredients', 'meal_entries', 'profile', 'habits', 'exercises'];

it('v5 → v6 conserva todas las filas de la 1.1.0 y la 1.2.0, y deja la aptitud como «no consta»', async () => {
  const db = openTestDb();
  for (const sql of MIGRATIONS.slice(0, 5)) await db.execAsync(sql);
  await db.execAsync(`
    PRAGMA user_version = 5;
    INSERT INTO profile VALUES (1, 'male', 30, 178, 80, 'moderate', 'cut', '2026-12-21');
    INSERT INTO foods (id, source, source_id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, base_unit, serving_unit, is_favorite, fetched_at)
      VALUES ('custom:u-whey', 'custom', 'u-whey', 'Whey', 400, 80, 8, 6, 30, 'g', 'scoop', 1, '2026-12-21');
    INSERT INTO recipes (id, name, servings, created_at, updated_at) VALUES ('r1', 'Batido', 1, '2026-12-21', '2026-12-21');
    INSERT INTO recipe_ingredients VALUES ('i1', 'r1', 'custom:u-whey', 0, 30, 1, 'scoop');
    INSERT INTO meal_entries (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at)
      VALUES ('m1', '2026-12-21', 'snack', 'custom:u-whey', 'Whey', 30, 120, 24, 2.4, 1.8, '2026-12-21T10:00:00Z');
  `);
  const read = () => Promise.all(TABLES.map((t) => db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`)));
  const before = await read();
  await migrate(db);
  const after = await read();

  after.forEach((rows, t) => {
    expect(rows).toHaveLength(before[t].length);
    rows.forEach((row, i) => expect(row).toMatchObject(before[t][i]));
  });
  expect(await db.getFirstAsync(`SELECT gluten_free, lactose_free, vegetarian FROM foods WHERE id = 'custom:u-whey'`)).toEqual({
    gluten_free: null,
    lactose_free: null,
    vegetarian: null,
  });
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  expect(await db.getFirstAsync('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' });
});

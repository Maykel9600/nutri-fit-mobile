import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { type Backup, BackupError, backupRepository, parseBackup } from '@/data/backup/backupRepository';
import { migrate } from '@/data/db/migrations';
import { buildMealEntry, duplicateEntries } from '@/domain/diary/diary';
import type { Food } from '@/domain/foods/types';
import { buildRecipeEntry, buildSnapshot, type Recipe } from '@/domain/recipes/recipes';
import { openTestDb, type TestDb } from '@/test/sqliteTestDb';

import { mealRepository } from './mealRepository';
import { recipeRepository } from './recipeRepository';
import { sqliteFoodStore } from './sqliteFoodStore';

let mockDb: TestDb;
jest.mock('@/data/db/client', () => ({ getDb: async () => mockDb }));

const whey: Food = {
  id: 'custom:u-whey',
  source: 'custom',
  sourceId: 'u-whey',
  name: 'Whey',
  per100g: { kcal: 400, proteinG: 80, carbsG: 8, fatG: 6 },
  servingG: 30,
  servingUnit: 'scoop',
};
const milk: Food = {
  id: 'off:milk',
  source: 'off',
  sourceId: 'milk',
  name: 'Leche',
  per100g: { kcal: 46, proteinG: 3.2, carbsG: 4.8, fatG: 1.6 },
  baseUnit: 'ml',
};
const shake: Recipe = {
  id: 'r1',
  name: 'Batido',
  servings: 1,
  updatedAt: '2026-12-21T10:00:00Z',
  ingredients: [
    { id: 'i1', food: whey, grams: 60, amount: 2, unit: 'scoop' },
    { id: 'i2', food: milk, grams: 250, amount: 250, unit: 'ml' },
  ],
};
const logShake = (id: string, date: string) =>
  buildRecipeEntry({
    id,
    recipeId: shake.id,
    snapshot: buildSnapshot(shake, 1),
    meal: 'snack',
    date,
    createdAt: `${date}T17:00:00Z`,
  });
const logWhey = (id: string, date: string) =>
  buildMealEntry({
    id,
    food: whey,
    grams: 30,
    amount: 1,
    unit: 'scoop',
    meal: 'breakfast',
    date,
    createdAt: `${date}T08:00:00Z`,
  });

beforeEach(async () => {
  mockDb = openTestDb();
  await migrate(mockDb);
  await sqliteFoodStore.upsertFoods([whey, milk], '2026-12-21T09:00:00Z');
});

describe('alimentos propios', () => {
  it('guarda porción y unidad, y se encuentra entre los propios', async () => {
    const own = await sqliteFoodStore.listOwn();
    expect(own.find((f) => f.id === whey.id)).toMatchObject({ servingG: 30, servingUnit: 'scoop', baseUnit: 'g' });
    expect(own.map((f) => f.id)).toContain('custom:builtin-water');
    expect(own.map((f) => f.id)).not.toContain(milk.id);
  });

  it('archivar lo oculta sin romper el diario ni las recetas', async () => {
    await mealRepository.save(logWhey('m1', '2026-12-21'));
    await recipeRepository.save(shake);
    await sqliteFoodStore.archive(whey.id);
    expect((await sqliteFoodStore.listOwn()).map((f) => f.id)).not.toContain(whey.id);
    expect(await sqliteFoodStore.searchLocal('whey', 10)).toEqual([]);
    expect(await mealRepository.listByDate('2026-12-21')).toHaveLength(1);
    expect((await recipeRepository.getById('r1'))?.ingredients).toHaveLength(2);
  });
});

describe('recetas y diario', () => {
  it('guarda la receta con sus ingredientes en orden y la reemplaza al editar', async () => {
    await recipeRepository.save(shake);
    const saved = await recipeRepository.getById('r1');
    expect(saved?.ingredients.map((i) => [i.food.name, i.amount, i.unit])).toEqual([
      ['Whey', 2, 'scoop'],
      ['Leche', 250, 'ml'],
    ]);
    await recipeRepository.save({ ...shake, name: 'Batido ligero', ingredients: [shake.ingredients[1]] });
    const list = await recipeRepository.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Batido ligero' });
    expect(list[0].ingredients).toHaveLength(1);
  });

  it('editar el alimento, editar la receta o borrarla no altera lo ya registrado', async () => {
    await recipeRepository.save(shake);
    await mealRepository.save(logShake('m1', '2026-12-20'));
    const before = await mealRepository.getById('m1');
    expect(before).toMatchObject({ kcal: 355, proteinG: 56, recipeId: 'r1' });

    await sqliteFoodStore.upsertFoods([{ ...whey, per100g: { ...whey.per100g, kcal: 1 } }], '2026-12-21T11:00:00Z');
    await recipeRepository.save({ ...shake, name: 'Otra cosa', ingredients: [shake.ingredients[1]] });
    expect(await mealRepository.getById('m1')).toEqual(before);

    await recipeRepository.remove('r1');
    expect(await mealRepository.getById('m1')).toEqual({ ...before, recipeId: undefined });
    expect(await mockDb.getAllAsync('SELECT * FROM recipe_ingredients')).toEqual([]);
  });

  it('una copia dañada no impide abrir el diario', async () => {
    await recipeRepository.save(shake);
    await mealRepository.save(logShake('m1', '2026-12-20'));
    await mockDb.runAsync(`UPDATE meal_entries SET snapshot = '{rota' WHERE id = 'm1'`);
    expect(await mealRepository.getById('m1')).toMatchObject({ kcal: 355, snapshot: undefined });
  });
});

describe('duplicar', () => {
  it('copia un día entero, conserva el original y se puede deshacer', async () => {
    await recipeRepository.save(shake);
    await mealRepository.saveMany([logWhey('a', '2026-12-18'), logShake('b', '2026-12-20')]);
    expect(await mealRepository.lastDatesBefore('2026-12-21')).toEqual({ breakfast: '2026-12-18', snack: '2026-12-20' });
    expect(await mealRepository.lastDatesBefore('2026-12-20')).toEqual({ breakfast: '2026-12-18' });

    const source = await mealRepository.listByDate('2026-12-20');
    let n = 0;
    const copies = duplicateEntries(source, {
      date: '2026-12-21',
      now: new Date('2026-12-21T09:00:00Z'),
      newId: () => `copy${++n}`,
    });
    await mealRepository.saveMany(copies);
    const [copied] = await mealRepository.listByDate('2026-12-21');
    expect(copied).toMatchObject({ kcal: 355, snapshot: source[0].snapshot, recipeId: 'r1' });

    await mealRepository.removeMany(copies.map((c) => c.id));
    expect(await mealRepository.listByDate('2026-12-21')).toEqual([]);
    expect(await mealRepository.listByDate('2026-12-20')).toEqual(source);
  });

  it('es todo o nada: si una fila falla no se copia ninguna', async () => {
    const bad = { ...logWhey('b', '2026-12-21'), foodId: 'off:no-existe' };
    await expect(mealRepository.saveMany([logWhey('a', '2026-12-21'), bad])).rejects.toThrow();
    expect(await mealRepository.listByDate('2026-12-21')).toEqual([]);
  });
});

describe('copia de seguridad', () => {
  const snapshotDb = async () => (await backupRepository.exportAll()).tables;

  async function fill() {
    await recipeRepository.save(shake);
    await mealRepository.saveMany([logWhey('a', '2026-12-20'), logShake('b', '2026-12-21')]);
    await sqliteFoodStore.upsertFoods([{ ...milk, id: 'off:cache', sourceId: 'cache' }], '2026-12-21T09:00:00Z');
  }

  it('exportar → JSON → importar en otra base recupera lo mismo', async () => {
    await fill();
    const json = JSON.stringify(await backupRepository.exportAll());
    const original = await snapshotDb();
    expect(original.foods.map((f) => f.id)).not.toContain('off:cache'); // solo caché: no se exporta

    mockDb = openTestDb();
    await migrate(mockDb);
    await mockDb.runAsync(`INSERT INTO habit_logs (date, habit_id, value) VALUES ('2026-01-01', 'steps', 1)`);
    await backupRepository.restore(parseBackup(json));

    expect(await snapshotDb()).toEqual(original);
    expect((await recipeRepository.getById('r1'))?.ingredients).toHaveLength(2);
    expect(await mockDb.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('una copia con filas no válidas no cambia nada', async () => {
    await fill();
    const before = await snapshotDb();
    const breakIt = async (mutate: (b: Backup) => void) => {
      const backup = parseBackup(JSON.stringify(await backupRepository.exportAll()));
      mutate(backup);
      await expect(backupRepository.restore(backup)).rejects.toMatchObject({ code: 'write' });
      expect(await snapshotDb()).toEqual(before);
    };
    await breakIt((b) => (b.tables.meal_entries[0].kcal = 'muchas'));
    await breakIt((b) => (b.tables.meal_entries[0].food_id = 'off:no-existe'));
    await breakIt((b) => b.tables.meal_entries.push(b.tables.meal_entries[0]));
  });

  it('ignora columnas desconocidas en lugar de llevarlas al SQL', async () => {
    await fill();
    const backup = parseBackup(JSON.stringify(await backupRepository.exportAll()));
    backup.tables.recipes[0]['x) VALUES (1); DROP TABLE foods; --'] = 1;
    await backupRepository.restore(backup);
    expect(await recipeRepository.list()).toHaveLength(1);
  });

  it('rechaza archivos ajenos y copias de versiones futuras', async () => {
    const backup = await backupRepository.exportAll();
    const codeOf = (json: string) => {
      try {
        parseBackup(json);
      } catch (e) {
        return e instanceof BackupError ? e.code : 'otro';
      }
      return 'ok';
    };
    expect(codeOf('hola')).toBe('invalid');
    expect(codeOf('{"app":"otra"}')).toBe('invalid');
    expect(codeOf(JSON.stringify({ ...backup, schemaVersion: 99 }))).toBe('newer');
    expect(codeOf(JSON.stringify(backup))).toBe('ok');
  });
});

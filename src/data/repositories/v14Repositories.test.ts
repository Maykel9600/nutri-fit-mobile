import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { backupRepository, parseBackup } from '@/data/backup/backupRepository';
import { migrate, MIGRATIONS } from '@/data/db/migrations';
import { demoRepository } from '@/data/demo/demoRepository';
import { validateQuick } from '@/domain/diary/diary';
import { isQuickEntry, type MealEntry } from '@/domain/diary/types';
import type { UserProfile } from '@/domain/nutrition/types';
import { getI18n } from '@/i18n/i18n';
import { openTestDb, type TestDb } from '@/test/sqliteTestDb';

import { bodyRepository } from './bodyRepository';
import { exportRepository } from './exportRepository';
import { fastRepository } from './fastRepository';
import { mealRepository } from './mealRepository';
import { profileRepository } from './profileRepository';
import { routineRepository } from './routineRepository';
import { shoppingRepository } from './shoppingRepository';
import { workoutRepository } from './workoutRepository';

let mockDb: TestDb;
jest.mock('@/data/db/client', () => ({ getDb: async () => mockDb }));

const DAY = '2026-12-23';
const ROUTINE = {
  id: 'r1',
  name: 'Empuje',
  exercises: [
    { exerciseId: 'ex-ohp', sets: 3, repsMin: 8, repsMax: 10 },
    { exerciseId: 'ex-bench', sets: 4, repsMin: 5, repsMax: 8 },
  ],
};
const quick = (extra: Partial<MealEntry> = {}): MealEntry => ({
  id: 'q1',
  date: DAY,
  meal: 'lunch',
  foodId: null,
  foodName: 'Menú del día',
  grams: 1,
  kcal: 800,
  proteinG: 30,
  carbsG: 0,
  fatG: 0,
  createdAt: `${DAY}T13:00:00Z`,
  ...extra,
});

beforeEach(async () => {
  mockDb = openTestDb();
  await migrate(mockDb);
});

describe('rutinas', () => {
  it('guarda el orden, y editarla no la mueve ni duplica sus ejercicios', async () => {
    await routineRepository.save(ROUTINE);
    await routineRepository.save({ ...ROUTINE, id: 'r2', name: 'Otra' });
    const edited = { ...ROUTINE, name: 'Empuje A', exercises: [...ROUTINE.exercises].reverse() };
    await routineRepository.save(edited);
    expect((await routineRepository.list()).map((r) => r.name)).toEqual(['Empuje A', 'Otra']);
    expect((await routineRepository.list())[0]).toEqual(edited);
  });

  it('el entreno recuerda su rutina, también al repetirlo, y sobrevive a que se borre', async () => {
    await routineRepository.save(ROUTINE);
    const id = await workoutRepository.createFromRoutine(DAY, ROUTINE);
    expect((await workoutRepository.getSession(id))?.session).toMatchObject({ name: 'Empuje', routineId: 'r1', completed: false });
    await workoutRepository.addSet(id, 'ex-bench', 8, 60);
    await workoutRepository.finishSession(id, 'Empuje');
    const copy = await workoutRepository.createSession(DAY, id);
    expect((await workoutRepository.getSession(copy))?.session.routineId).toBe('r1');
    await routineRepository.remove('r1');
    expect((await workoutRepository.getSession(id))?.session).toMatchObject({ name: 'Empuje', completed: true });
    expect((await workoutRepository.getSession(id))?.session.routineId).toBeUndefined();
  });

  it('volumen e historial solo cuentan entrenos terminados', async () => {
    const done = await workoutRepository.createSession(DAY);
    await workoutRepository.addSet(done, 'ex-bench', 8, 60);
    await workoutRepository.addSet(done, 'ex-bench', 7, 60);
    await workoutRepository.finishSession(done, '');
    const open = await workoutRepository.createSession(DAY);
    await workoutRepository.addSet(open, 'ex-bench', 8, 100);
    expect(await workoutRepository.setsByMuscle(DAY, DAY)).toEqual({ chest: 2 });
    expect((await workoutRepository.exerciseSets('ex-bench')).map((s) => s.weightKg)).toEqual([60, 60]);
  });
});

describe('peso y medidas', () => {
  it('anotar el peso desde el perfil no borra las medidas del día', async () => {
    await bodyRepository.save({ date: DAY, weightKg: 80, waistCm: 85 });
    await bodyRepository.saveWeight(DAY, 79.5);
    expect(await bodyRepository.list()).toEqual([{ date: DAY, weightKg: 79.5, waistCm: 85 }]);
    await bodyRepository.save({ date: DAY, waistCm: 84 });
    expect(await bodyRepository.list()).toEqual([{ date: DAY, waistCm: 84 }]);
  });

  it('los datos de demostración ni pisan los reales ni cuentan para el gasto, y se van enteros', async () => {
    await bodyRepository.save({ date: '2026-12-20', weightKg: 91 });
    await demoRepository.load({ today: DAY, locale: 'es', weightKg: 80 });
    expect((await bodyRepository.list()).length).toBeGreaterThan(8);
    expect(await bodyRepository.expenditureData('2026-11-25', DAY)).toEqual({
      weights: [{ date: '2026-12-20', value: 91 }],
      intake: [],
    });
    await demoRepository.clear();
    expect(await bodyRepository.list()).toEqual([{ date: '2026-12-20', weightKg: 91 }]);
    expect(await demoRepository.hasDemoData()).toBe(false);
  });
});

describe('ayuno', () => {
  it('solo puede haber uno en curso', async () => {
    await fastRepository.start('2026-12-22T20:00:00Z', 12);
    await expect(fastRepository.start('2026-12-22T21:00:00Z', 14)).rejects.toThrow();
    const active = (await fastRepository.getActive())!;
    await fastRepository.end(active.id, '2026-12-23T08:00:00Z');
    expect(await fastRepository.getActive()).toBeNull();
    expect(await fastRepository.listEnded()).toEqual([{ ...active, endedAt: '2026-12-23T08:00:00Z' }]);
    await fastRepository.start('2026-12-23T20:00:00Z', 14);
  });
});

describe('lista de la compra', () => {
  it('actualizar desde el plan conserva lo apuntado a mano', async () => {
    const plan = (id: string) => ({ id, name: 'Arroz', group: 'carb' as const, quantity: 500, baseUnit: 'g' as const, checked: false, fromPlan: true });
    const own = { id: 'own', name: 'Servilletas', group: 'other' as const, checked: false, fromPlan: false };
    await shoppingRepository.replacePlanItems([plan('a')]);
    await shoppingRepository.add(own);
    await shoppingRepository.setChecked('own', true);
    await shoppingRepository.replacePlanItems([plan('b')]);
    expect(await shoppingRepository.list()).toEqual([{ ...own, checked: true }, plan('b')]);
  });
});

describe('entrada rápida', () => {
  it('se guarda y se reconoce sin alimento', async () => {
    await mealRepository.save(quick());
    const [entry] = await mealRepository.listByDate(DAY);
    expect(entry).toMatchObject({ foodName: 'Menú del día', kcal: 800, foodId: null });
    expect(isQuickEntry(entry)).toBe(true);
    expect(entry.snapshot).toBeUndefined();
  });
  it('exige calorías y acepta coma decimal', () => {
    const form = { name: '', kcal: '', protein: '', carbs: '', fat: '' };
    expect(validateQuick(form).ok).toBe(false);
    expect(validateQuick({ ...form, kcal: '250,5', protein: 'x' }).ok).toBe(false);
    expect(validateQuick({ ...form, kcal: '250' })).toMatchObject({ ok: true, name: '', nutrients: { kcal: 250, proteinG: 0 } });
  });
});

describe('copia de seguridad', () => {
  const PROFILE: UserProfile = {
    sex: 'female',
    age: 30,
    heightCm: 165,
    weightKg: 65,
    activityLevel: 'moderate',
    goal: 'cut',
    measuredTdee: 2050,
    goalWeightKg: 60,
  };
  const fill = async () => {
    await profileRepository.save(PROFILE);
    await routineRepository.save(ROUTINE);
    await workoutRepository.createFromRoutine(DAY, ROUTINE);
    await bodyRepository.save({ date: DAY, weightKg: 65, waistCm: 70 });
    await fastRepository.start('2026-12-22T20:00:00Z', 12);
    await shoppingRepository.add({ id: 's', name: 'Pan', group: 'other', checked: true, fromPlan: false });
    await mealRepository.save(quick({ fiberG: 4 }));
  };
  const read = async () => [
    await profileRepository.get(),
    await routineRepository.list(),
    (await workoutRepository.getActiveSession())?.routineId,
    await bodyRepository.list(),
    await fastRepository.getActive(),
    await shoppingRepository.list(),
    await mealRepository.listByDate(DAY),
  ];

  it('va y vuelve con todo lo nuevo', async () => {
    await fill();
    const before = await read();
    const json = JSON.stringify(await backupRepository.exportAll());
    mockDb = openTestDb();
    await migrate(mockDb);
    await backupRepository.restore(parseBackup(json));
    expect(await read()).toEqual(before);
  });

  it('una copia de la 1.3.0 se restaura y deja vacío lo que no existía', async () => {
    const old = openTestDb();
    for (const sql of MIGRATIONS.slice(0, 6)) await old.execAsync(sql);
    await old.execAsync(`INSERT INTO profile VALUES (1, 'male', 30, 178, 80, 'moderate', 'cut', '2026-12-21');
      INSERT INTO workout_sessions (id, date, name, completed, created_at) VALUES ('w', '${DAY}', 'A', 0, '${DAY}');`);
    const current = await backupRepository.exportAll();
    const tables: Record<string, unknown[]> = {};
    for (const name of Object.keys(current.tables)) {
      if (await old.getFirstAsync(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '${name}'`)) {
        tables[name] = await old.getAllAsync(`SELECT * FROM ${name}`);
      }
    }
    expect(tables.body_logs).toBeUndefined();
    await fill();
    await backupRepository.restore(parseBackup(JSON.stringify({ ...current, schemaVersion: 6, tables })));
    expect(await profileRepository.get()).toMatchObject({ weightKg: 80, goal: 'cut' });
    expect((await workoutRepository.getActiveSession())?.id).toBe('w');
    expect([await bodyRepository.list(), await routineRepository.list(), await shoppingRepository.list(), await fastRepository.getActive()]).toEqual([[], [], [], null]);
  });
});

it('las hojas de cálculo llevan cabecera y una fila por registro', async () => {
  await mealRepository.save(quick({ foodName: '' }));
  await bodyRepository.save({ date: DAY, weightKg: 65 });
  const id = await workoutRepository.createSession(DAY);
  await workoutRepository.addSet(id, 'ex-bench', 8, 60);
  await workoutRepository.finishSession(id, 'Empuje');
  for (const locale of ['es', 'en'] as const) {
    const i18n = getI18n(locale);
    for (const kind of ['diary', 'workouts', 'body'] as const) {
      const rows = await exportRepository[kind](i18n);
      expect(rows).toHaveLength(2);
      expect(rows[1]).toHaveLength(rows[0].length);
      expect(rows[1][0]).toBe(DAY);
    }
    expect((await exportRepository.diary(i18n))[1][2]).toBe(i18n.t('quick.name'));
  }
});

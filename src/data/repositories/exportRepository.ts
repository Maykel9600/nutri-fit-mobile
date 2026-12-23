import { getDb } from '@/data/db/client';
import { isQuickEntry } from '@/domain/diary/types';
import type { Cell } from '@/domain/export/csv';
import type { I18n } from '@/i18n/i18n';

import { bodyRepository } from './bodyRepository';
import { type MealRow, toEntry } from './mealRepository';

export const EXPORT_KINDS = ['diary', 'workouts', 'body'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** Filas de cada hoja, con la cabecera y los nombres en el idioma de la app. */
export const exportRepository: Record<ExportKind, (i18n: I18n) => Promise<Cell[][]>> = {
  async diary({ t, foodName }) {
    const db = await getDb();
    const rows = await db.getAllAsync<MealRow>('SELECT * FROM meal_entries ORDER BY date, created_at');
    return [
      [t('csv.date'), t('csv.meal'), t('csv.food'), t('csv.amount'), t('csv.unit'), 'kcal', ...(['protein', 'carbs', 'fat', 'fiber'] as const).map((k) => `${t(`macro.${k}`)} (g)`)],
      ...rows.map(toEntry).map((e) => {
        const quick = isQuickEntry(e);
        return [
          e.date,
          t(`meal.${e.meal}`),
          foodName({ id: e.foodId ?? '', name: e.foodName || t('quick.name') }),
          quick ? undefined : e.grams,
          quick ? undefined : e.baseUnit,
          e.kcal,
          e.proteinG,
          e.carbsG,
          e.fatG,
          e.fiberG,
        ];
      }),
    ];
  },

  async workouts({ t, exerciseName }) {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      date: string;
      session: string;
      exercise_id: string;
      exercise: string;
      muscle_group: string;
      set_index: number;
      reps: number;
      weight_kg: number;
    }>(
      `SELECT s.date, s.name AS session, w.exercise_id, e.name AS exercise, e.muscle_group, w.set_index, w.reps, w.weight_kg
       FROM workout_sets w
       JOIN workout_sessions s ON s.id = w.session_id
       JOIN exercises e ON e.id = w.exercise_id
       WHERE s.completed = 1 ORDER BY s.date, s.created_at, w.rowid`,
    );
    return [
      [t('csv.date'), t('nav.workout'), t('csv.exercise'), t('workout.muscleGroup'), t('workout.set'), t('csv.repsOrMinutes'), t('csv.weight')],
      ...rows.map((r) => [
        r.date,
        r.session,
        exerciseName(r.exercise_id, r.exercise),
        t(`muscle.${r.muscle_group}` as 'muscle.core'),
        r.set_index,
        r.reps,
        r.weight_kg,
      ]),
    ];
  },

  async body({ t }) {
    return [
      [t('csv.date'), ...(['weightKg', 'waistCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'] as const).map((f) => `${t(`body.${f}`)} (${f === 'weightKg' ? 'kg' : 'cm'})`)],
      ...(await bodyRepository.list()).map((l) => [l.date, l.weightKg, l.waistCm, l.hipCm, l.chestCm, l.armCm, l.thighCm]),
    ];
  },
};

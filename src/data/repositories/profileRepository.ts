import { getDb } from '@/data/db/client';
import type { ActivityLevel, Goal, Sex, UserProfile } from '@/domain/nutrition/types';

interface ProfileRow {
  sex: Sex;
  age: number;
  height_cm: number;
  weight_kg: number;
  activity_level: ActivityLevel;
  goal: Goal;
  measured_tdee: number | null;
  goal_weight_kg: number | null;
}

export const profileRepository = {
  async get(): Promise<UserProfile | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<ProfileRow>(
      'SELECT sex, age, height_cm, weight_kg, activity_level, goal, measured_tdee, goal_weight_kg FROM profile WHERE id = 1',
    );
    if (!row) return null;
    return {
      sex: row.sex,
      age: row.age,
      heightCm: row.height_cm,
      weightKg: row.weight_kg,
      activityLevel: row.activity_level,
      goal: row.goal,
      measuredTdee: row.measured_tdee ?? undefined,
      goalWeightKg: row.goal_weight_kg ?? undefined,
    };
  },

  async save(p: UserProfile): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO profile (id, sex, age, height_cm, weight_kg, activity_level, goal, measured_tdee, goal_weight_kg, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         sex = excluded.sex,
         age = excluded.age,
         height_cm = excluded.height_cm,
         weight_kg = excluded.weight_kg,
         activity_level = excluded.activity_level,
         goal = excluded.goal,
         measured_tdee = excluded.measured_tdee,
         goal_weight_kg = excluded.goal_weight_kg,
         updated_at = excluded.updated_at`,
      [
        p.sex,
        p.age,
        p.heightCm,
        p.weightKg,
        p.activityLevel,
        p.goal,
        p.measuredTdee ?? null,
        p.goalWeightKg ?? null,
        new Date().toISOString(),
      ],
    );
  },
};

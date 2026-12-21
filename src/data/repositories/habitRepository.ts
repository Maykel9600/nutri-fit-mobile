import { getDb } from '@/data/db/client';
import type { Habit, HabitKind } from '@/domain/habits/habits';

interface HabitRow {
  id: string;
  label: string;
  kind: HabitKind;
  unit: string | null;
  daily_target: number | null;
  sort_order: number;
}

export interface HabitLog {
  date: string;
  habitId: string;
  value: number;
}

export interface HabitRepository {
  listActive(): Promise<Habit[]>;
  /** Registros entre dos días (incluidos), formato `YYYY-MM-DD`. */
  listLogs(from: string, to: string): Promise<HabitLog[]>;
  /** Guarda el valor del día; 0 borra el registro. */
  setValue(date: string, habitId: string, value: number): Promise<void>;
}

export const habitRepository: HabitRepository = {
  async listActive() {
    const db = await getDb();
    const rows = await db.getAllAsync<HabitRow>(
      'SELECT id, label, kind, unit, daily_target, sort_order FROM habits WHERE active = 1 ORDER BY sort_order',
    );
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      kind: r.kind,
      unit: r.unit ?? undefined,
      dailyTarget: r.daily_target ?? undefined,
      sortOrder: r.sort_order,
    }));
  },

  async listLogs(from, to) {
    const db = await getDb();
    const rows = await db.getAllAsync<{ date: string; habit_id: string; value: number }>(
      'SELECT date, habit_id, value FROM habit_logs WHERE date BETWEEN ? AND ?',
      [from, to],
    );
    return rows.map((r) => ({ date: r.date, habitId: r.habit_id, value: r.value }));
  },

  async setValue(date, habitId, value) {
    const db = await getDb();
    if (value <= 0) {
      await db.runAsync('DELETE FROM habit_logs WHERE date = ? AND habit_id = ?', [date, habitId]);
      return;
    }
    await db.runAsync(
      `INSERT INTO habit_logs (date, habit_id, value) VALUES (?, ?, ?)
       ON CONFLICT(date, habit_id) DO UPDATE SET value = excluded.value, is_demo = 0`,
      [date, habitId, value],
    );
  },
};

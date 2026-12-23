import { getDb } from '@/data/db/client';
import type { BodyField, BodyLog } from '@/domain/body/body';

type Column = 'weight_kg' | 'waist_cm' | 'hip_cm' | 'chest_cm' | 'arm_cm' | 'thigh_cm';
type BodyRow = { date: string } & Record<Column, number | null>;

const COLUMN: Record<BodyField, Column> = {
  weightKg: 'weight_kg',
  waistCm: 'waist_cm',
  hipCm: 'hip_cm',
  chestCm: 'chest_cm',
  armCm: 'arm_cm',
  thighCm: 'thigh_cm',
};
const FIELDS = Object.entries(COLUMN) as [BodyField, Column][];

const toLog = (r: BodyRow): BodyLog => ({
  date: r.date,
  ...Object.fromEntries(FIELDS.flatMap(([field, column]) => (r[column] === null ? [] : [[field, r[column]]]))),
});

export const bodyRepository = {
  /** Del más antiguo al más reciente. */
  async list(): Promise<BodyLog[]> {
    const db = await getDb();
    return (await db.getAllAsync<BodyRow>('SELECT * FROM body_logs ORDER BY date')).map(toLog);
  },

  /** Guarda el día entero: un campo ausente se borra. */
  async save(log: BodyLog): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO body_logs (date, ${FIELDS.map(([, c]) => c).join(', ')}, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      [log.date, ...FIELDS.map(([f]) => log[f] ?? null)],
    );
  },

  /** Anota solo el peso, sin tocar las medidas de ese día. */
  async saveWeight(date: string, weightKg: number): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO body_logs (date, weight_kg) VALUES (?, ?)
       ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg, is_demo = 0`,
      [date, weightKg],
    );
  },

  async remove(date: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM body_logs WHERE date = ?', [date]);
  },

  /** Datos reales para medir el gasto: los de demostración falsearían el resultado. */
  async expenditureData(from: string, to: string) {
    const db = await getDb();
    const [weights, intake] = await Promise.all([
      db.getAllAsync<{ date: string; value: number }>(
        `SELECT date, weight_kg AS value FROM body_logs
         WHERE date BETWEEN ? AND ? AND weight_kg IS NOT NULL AND is_demo = 0 ORDER BY date`,
        [from, to],
      ),
      db.getAllAsync<{ date: string; kcal: number }>(
        `SELECT date, SUM(kcal) AS kcal FROM meal_entries
         WHERE date BETWEEN ? AND ? AND id NOT LIKE 'demo-%' GROUP BY date`,
        [from, to],
      ),
    ]);
    return { weights, intake };
  },
};

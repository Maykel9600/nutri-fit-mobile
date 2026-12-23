import { getDb } from '@/data/db/client';
import type { Fast } from '@/domain/fasting/fasting';
import { createId } from '@/lib/id';

interface FastRow {
  id: string;
  started_at: string;
  ended_at: string | null;
  target_hours: number;
}

const toFast = (r: FastRow): Fast => ({
  id: r.id,
  startedAt: r.started_at,
  endedAt: r.ended_at ?? undefined,
  targetHours: r.target_hours,
});

export const fastRepository = {
  async getActive(): Promise<Fast | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<FastRow>('SELECT * FROM fasts WHERE ended_at IS NULL');
    return row ? toFast(row) : null;
  },

  async listEnded(limit = 14): Promise<Fast[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<FastRow>(
      'SELECT * FROM fasts WHERE ended_at IS NOT NULL ORDER BY started_at DESC LIMIT ?',
      [limit],
    );
    return rows.map(toFast);
  },

  async start(startedAt: string, targetHours: number): Promise<void> {
    const db = await getDb();
    await db.runAsync('INSERT INTO fasts (id, started_at, target_hours) VALUES (?, ?, ?)', [
      createId('f-'),
      startedAt,
      targetHours,
    ]);
  },

  async setStart(id: string, startedAt: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('UPDATE fasts SET started_at = ? WHERE id = ?', [startedAt, id]);
  },

  async end(id: string, endedAt: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('UPDATE fasts SET ended_at = ? WHERE id = ?', [endedAt, id]);
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM fasts WHERE id = ?', [id]);
  },
};

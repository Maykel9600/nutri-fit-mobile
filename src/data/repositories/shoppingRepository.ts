import { getDb } from '@/data/db/client';
import type { BaseUnit } from '@/domain/foods/types';
import type { ShoppingGroup, ShoppingItem } from '@/domain/shopping/shopping';

interface ShoppingRow {
  id: string;
  name: string;
  food_id: string | null;
  group_key: ShoppingGroup;
  quantity: number | null;
  base_unit: BaseUnit | null;
  pieces: number | null;
  checked: number;
  from_plan: number;
}

async function insert(db: Awaited<ReturnType<typeof getDb>>, i: ShoppingItem) {
  await db.runAsync(
    `INSERT INTO shopping_items (id, position, name, food_id, group_key, quantity, base_unit, pieces, checked, from_plan)
     VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM shopping_items), ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      i.id,
      i.name,
      i.foodId ?? null,
      i.group,
      i.quantity ?? null,
      i.baseUnit ?? null,
      i.pieces ?? null,
      i.checked ? 1 : 0,
      i.fromPlan ? 1 : 0,
    ],
  );
}

export const shoppingRepository = {
  async list(): Promise<ShoppingItem[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<ShoppingRow>('SELECT * FROM shopping_items ORDER BY position');
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      foodId: r.food_id ?? undefined,
      group: r.group_key,
      quantity: r.quantity ?? undefined,
      baseUnit: r.base_unit ?? undefined,
      pieces: r.pieces ?? undefined,
      checked: r.checked === 1,
      fromPlan: r.from_plan === 1,
    }));
  },

  /** Sustituye lo que venía del plan; lo apuntado a mano se queda. */
  async replacePlanItems(items: readonly ShoppingItem[]): Promise<void> {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM shopping_items WHERE from_plan = 1');
      for (const i of items) await insert(db, i);
    });
  },

  async add(item: ShoppingItem): Promise<void> {
    await insert(await getDb(), item);
  },

  async setChecked(id: string, checked: boolean): Promise<void> {
    const db = await getDb();
    await db.runAsync('UPDATE shopping_items SET checked = ? WHERE id = ?', [checked ? 1 : 0, id]);
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM shopping_items WHERE id = ?', [id]);
  },

  async clear(): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM shopping_items');
  },
};

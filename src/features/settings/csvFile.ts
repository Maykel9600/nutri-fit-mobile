import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { type ExportKind, exportRepository } from '@/data/repositories/exportRepository';
import { toDateKey } from '@/domain/diary/dates';
import { toCsv } from '@/domain/export/csv';
import type { I18n } from '@/i18n/i18n';

/** Prepara el CSV y abre el menú de compartir. Devuelve `false` si no hay ningún registro. */
export async function shareCsv(kind: ExportKind, i18n: I18n): Promise<boolean> {
  const rows = await exportRepository[kind](i18n);
  if (rows.length <= 1) return false;
  const file = new File(Paths.cache, `nutrifit-${kind}-${toDateKey(new Date())}.csv`);
  file.create({ overwrite: true });
  await file.write(toCsv(rows, i18n.decimal));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
  return true;
}

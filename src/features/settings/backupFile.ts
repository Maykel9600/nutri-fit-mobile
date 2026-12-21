import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { type Backup, BackupError, backupRepository, parseBackup } from '@/data/backup/backupRepository';
import { toDateKey } from '@/domain/diary/dates';
import type { Settings } from '@/state/settings';

/** Margen amplio: años de registros ocupan unos pocos MB. */
const MAX_BYTES = 50 * 1024 * 1024;

export const canShare = () => Sharing.isAvailableAsync();

const fileName = () => `nutrifit-${toDateKey(new Date())}.json`;

async function serialize(settings: Settings): Promise<string> {
  const backup: Backup = { ...(await backupRepository.exportAll()), settings };
  return JSON.stringify(backup);
}

/** Escribe la copia en la caché y abre el menú de compartir: el usuario decide dónde guardarla. */
export async function shareBackup(settings: Settings): Promise<void> {
  const file = new File(Paths.cache, fileName());
  file.create({ overwrite: true });
  await file.write(await serialize(settings));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
}

/**
 * Android: guarda la copia en una carpeta del teléfono. El menú de compartir de Android no siempre ofrece
 * esa opción (el de iOS sí: «Guardar en Archivos»). Devuelve `false` si el usuario cancela.
 */
export async function saveBackupToFolder(settings: Settings): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String(error))) return false;
    throw error;
  }
  await folder.createFile(fileName(), 'application/json').write(await serialize(settings));
  return true;
}

/** Deja elegir un archivo y lo valida; `null` si el usuario cancela. */
export async function pickBackup(): Promise<Backup | null> {
  // Sin filtro por tipo: muchos gestores de archivos de Android no reconocen «application/json».
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const [asset] = result.assets;
  if ((asset.size ?? 0) > MAX_BYTES) throw new BackupError('invalid', 'too large');
  return parseBackup(await new File(asset.uri).text());
}

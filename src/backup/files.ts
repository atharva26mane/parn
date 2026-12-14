// The phone side of backups: sharing a file, picking one, and the weekly files in the app's own folder.
// expo-file-system writes and reads the files and opens the file picker; expo-sharing opens Android's share sheet.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { BackupInfo } from './backup';

const weeklyDir = () => new Directory(Paths.document, 'backups');

/** Writes the text to a file and opens the share sheet, so it can be saved to Files or Drive or sent. False when sharing can't open. */
export async function shareBackup(name: string, text: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: name, UTI: 'public.json' });
  return true;
}

/** Opens the file picker. Null when the person backs out. */
export async function pickBackupText(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', '*/*'] });
  if (picked.canceled || !picked.result) return null;
  return picked.result.text();
}

export async function listWeekly(): Promise<BackupInfo[]> {
  const dir = weeklyDir();
  if (!dir.exists) return [];
  return dir.list().flatMap((f) => (f instanceof File ? [{ name: f.name, size: f.size ?? undefined }] : []));
}

export async function saveWeekly(name: string, text: string): Promise<void> {
  const dir = weeklyDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
}

export async function readWeekly(name: string): Promise<string | null> {
  const file = new File(weeklyDir(), name);
  return file.exists ? file.text() : null;
}

export async function removeWeekly(names: readonly string[]): Promise<void> {
  for (const n of names) {
    const file = new File(weeklyDir(), n);
    if (file.exists) file.delete();
  }
}

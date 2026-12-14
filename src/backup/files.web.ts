// Web build (pictures only): weekly files live in memory and sharing or picking a file is not offered.
import type { BackupInfo } from './backup';

const store = new Map<string, string>();

export async function shareBackup(): Promise<boolean> {
  return false;
}
export async function pickBackupText(): Promise<string | null> {
  return null;
}
export async function listWeekly(): Promise<BackupInfo[]> {
  return [...store.entries()].map(([name, text]) => ({ name, size: text.length }));
}
export async function saveWeekly(name: string, text: string): Promise<void> {
  store.set(name, text);
}
export async function readWeekly(name: string): Promise<string | null> {
  return store.get(name) ?? null;
}
export async function removeWeekly(names: readonly string[]): Promise<void> {
  for (const n of names) store.delete(n);
}

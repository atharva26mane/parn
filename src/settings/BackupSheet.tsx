// Settings → Backup and restore, from Daily Log Next's BackupSheet: export a file, import one (merges, never deletes), and
// the weekly copies kept on this phone with Restore and "Back up now". Daily Log Next's browser storage line is web only.
import { useCallback, useEffect, useState } from 'react';
import { Alert as RNAlert, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, KitText, SettingsGroup, SettingsRow, useToast } from '../components/kit';
import { getDb } from '../db';
import { dayKey } from '../lib/day';
import { haptic } from '../lib/haptics';
import { backupFileName, backupSize, backupText, buildBackup, importBackup, readBackup, rowCount, sortBackups, weeklyDay, BackupReadError, type BackupFile, type BackupInfo } from '../backup/backup';
import { listWeekly, pickBackupText, readWeekly, shareBackup } from '../backup/files';
import { runWeeklyBackup } from '../backup/weekly';

type Props = { visible: boolean; onClose: () => void; userId: string };

export function BackupSheet({ visible, onClose, userId }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | 'now' | null>(null);

  const refresh = useCallback(async () => setList(sortBackups(await listWeekly().catch(() => []))), []);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    void listWeekly().catch(() => []).then((l) => { if (live) setList(sortBackups(l)); });
    return () => { live = false; };
  }, [visible]);

  const label = (b: BackupInfo) => {
    const [y, m, d] = weeklyDay(b.name).split('-').map(Number);
    return new Date(y, m - 1, d, 12).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };

  const doExport = async () => {
    setBusy('export');
    try {
      const file = await buildBackup(await getDb(), userId);
      const shared = await shareBackup(backupFileName(dayKey(new Date())), backupText(file));
      if (shared) haptic.success();
      else toast({ message: t('backup.shareFailed'), kind: 'warning' });
    } catch {
      toast({ message: t('backup.shareFailed'), kind: 'warning' });
    }
    setBusy(null);
  };

  // Read, then ask before merging, as Daily Log Next does.
  const askImport = (text: string | null) => {
    if (text === null) return;
    let file: BackupFile;
    try {
      file = readBackup(text, userId);
    } catch (e) {
      toast({ message: t(`backup.problem.${e instanceof BackupReadError ? e.problem : 'bad'}`), kind: 'warning' });
      return;
    }
    RNAlert.alert(t('backup.confirm.title'), t('backup.confirm.text', { count: rowCount(file) }), [
      { text: t('backup.confirm.cancel'), style: 'cancel' },
      {
        text: t('backup.confirm.ok'),
        onPress: () =>
          void (async () => {
            setBusy('import');
            try {
              const r = await importBackup(await getDb(), userId, file);
              haptic.success();
              toast({ message: t('backup.imported', { count: r.added }), kind: 'success' });
            } catch {
              toast({ message: t('backup.problem.bad'), kind: 'warning' });
            }
            setBusy(null);
          })(),
      },
    ]);
  };

  const doImport = async () => askImport(await pickBackupText().catch(() => null));
  const restore = async (b: BackupInfo) => {
    const text = await readWeekly(b.name).catch(() => null);
    if (text === null) toast({ message: t('backup.weekly.restoreFailed'), kind: 'warning' });
    else askImport(text);
  };
  const backUpNow = async () => {
    setBusy('now');
    const r = await runWeeklyBackup(await getDb(), userId, new Date(), true);
    if (r === 'saved') haptic.success();
    toast({ message: t(r === 'saved' ? 'backup.weekly.saved' : 'backup.weekly.failed'), kind: r === 'saved' ? 'success' : 'warning' });
    await refresh();
    setBusy(null);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('backup.title')} testID="backup-sheet">
      <View style={s.body}>
        <KitText size="label" tone="text2">{t('backup.intro')}</KitText>
        <View style={s.block}>
          <Button full icon={Icons.Download} label={t('backup.export')} onPress={() => void doExport()} disabled={busy !== null} testID="backup-export" />
          <Button variant="outline" full icon={Icons.Undo} label={t('backup.import')} onPress={() => void doImport()} disabled={busy !== null} testID="backup-import" />
        </View>
        {/* Daily Log Next's weekly part: a heading, what it does, then the list (or "none yet") and Back up now. */}
        <View style={s.block}>
          <KitText size="label" role="bodyBold" tone="text2" header style={s.h3}>{t('backup.weekly.title')}</KitText>
          <KitText size="label" tone="text2">{t('backup.weekly.about')}</KitText>
          {list?.length ? (
            <SettingsGroup testID="backup-weekly" lineInset="text" style={s.flush}>
              {list.map((b) => (
                <SettingsRow
                  key={b.name}
                  kind="custom"
                  title={label(b)}
                  description={backupSize(b.size)}
                  hint={t('backup.weekly.restoreHint', { day: label(b) })}
                  right={<Button small variant="ghost" label={t('backup.weekly.restore')} onPress={() => void restore(b)} disabled={busy !== null} testID={`backup-restore-${weeklyDay(b.name)}`} />}
                  testID={`backup-row-${weeklyDay(b.name)}`}
                />
              ))}
            </SettingsGroup>
          ) : (
            <View testID="backup-none"><KitText size="label" tone="text2">{t('backup.weekly.none')}</KitText></View>
          )}
        </View>
        <Button variant="outline" full icon={Icons.Download} label={t('backup.weekly.now')} onPress={() => void backUpNow()} disabled={busy !== null} testID="backup-now" />
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  block: { gap: 8 },
  h3: { marginHorizontal: 16 },
  flush: { marginBottom: 0 },
});

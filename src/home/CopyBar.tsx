// Daily Log Next's Home copy buttons (features/today/HomeCards HomeActions): "Copy today" and "Last 3 days",
// shown only when Settings → "Show copy buttons" is on.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db';
import { Button, Icons, useToast } from '../components/kit';
import { copyText } from '../lib/copy';
import { haptic } from '../lib/haptics';
import { getCopyButtons, last3Copy, onCopyButtons, todayCopy } from './copyButtons';

export function CopyBar({ userId, goal }: { userId: string; goal: number }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [on, setOn] = useState(false);

  useEffect(() => {
    let live = true;
    void getDb().then((db) => getCopyButtons(db, userId)).then((v) => { if (live) setOn(v); }).catch(() => undefined);
    const off = onCopyButtons((v) => { if (live) setOn(v); });
    return () => { live = false; off(); };
  }, [userId]);

  if (!on) return null;

  const done = (ok: boolean, message: string) => {
    if (ok) haptic.success();
    else haptic.warn();
    toast({ message: ok ? message : t('copyBar.failed'), kind: ok ? 'success' : 'warning' });
  };

  const copyToday = async () => {
    const db = await getDb();
    done(await copyText(await todayCopy(db, userId, goal)), t('copyBar.todayOk'));
  };

  const copy3 = async () => {
    const db = await getDb();
    const r = await last3Copy(db, userId, goal);
    if (!r) {
      toast({ message: t('copyBar.empty'), kind: 'warning' });
      return;
    }
    done(await copyText(r.text), t('copyBar.daysOk', { count: r.days }));
  };

  return (
    <View style={styles.row} testID="home-copy">
      <View style={styles.cell}><Button full variant="secondary" icon={Icons.CopyIcon} label={t('copyBar.today')} onPress={() => void copyToday()} testID="home-copy-today" /></View>
      <View style={styles.cell}><Button full variant="outline" label={t('copyBar.last3')} onPress={() => void copy3()} testID="home-copy-3" /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1 },
});

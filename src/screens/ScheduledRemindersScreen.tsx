// Settings → Scheduled reminders: what the phone has queued, Today and Tomorrow, and whether it matches the plan, with
// "Fix now". Built on the kit (sheet, alert, button, rows) so it looks like the rest of the app in every theme.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Alert, BottomSheet, Button, KitText } from '../components/kit';
import { onWaterChanged } from '../lib/waterEvents';
import { emitRemindersChanged, onRemindersChanged, resyncReminders } from '../reminders';
import type { ListItem } from '../reminders/overview';
import { loadRemindersOverview, type RemindersOverview } from '../reminders/overviewData';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Shows what the phone has queued, grouped Today and Tomorrow, and whether it matches the plan. */
export function ScheduledRemindersScreen({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('scheduled.title')} testID="scheduled-sheet">
      {visible ? <Body userId={userId} /> : null}
    </BottomSheet>
  );
}

function Body({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [data, setData] = useState<RemindersOverview | null>(null);
  const [fixing, setFixing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await loadRemindersOverview(userId));
    } catch {
      setData(null);
    }
  }, [userId]);

  useEffect(() => {
    void Promise.resolve().then(load);
    // The app re-plans a moment after a log or a settings change; look again a little later so the list is current.
    let timers: ReturnType<typeof setTimeout>[] = [];
    const refreshSoon = () => {
      timers.forEach(clearTimeout);
      timers = [setTimeout(() => void load(), 700), setTimeout(() => void load(), 2500)];
    };
    const offWater = onWaterChanged(refreshSoon);
    const offSettings = onRemindersChanged(refreshSoon);
    return () => { timers.forEach(clearTimeout); offWater(); offSettings(); };
  }, [load]);

  async function fix() {
    setFixing(true);
    try {
      await resyncReminders(userId);
    } catch {
      // The list below shows the real state either way.
    }
    await load();
    setFixing(false);
    emitRemindersChanged();
  }

  const row = (item: ListItem, i: number) => {
    const time = hhmm(item.at);
    return (
      <View key={item.id}>
        {i ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
        <View accessible accessibilityLabel={t(item.snoozed ? 'scheduled.itemSnoozed' : 'scheduled.item', { time, ml: item.ml })} style={styles.item}>
          <KitText role="bodySemi" tabular style={styles.grow}>{t('scheduled.item', { time, ml: item.ml })}</KitText>
          {item.snoozed ? (
            <View style={[styles.tag, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
              <KitText size="caption" role="bodySemi" tone="text2">{t('scheduled.snoozed')}</KitText>
            </View>
          ) : null}
        </View>
      </View>
    );
  };
  const group = (title: string, items: ListItem[], testID: string) => (
    <View style={styles.group} testID={testID}>
      <KitText size="label" role="bodyBold" tone="text2" header>{title}</KitText>
      <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)]}>
        {items.length ? items.map(row) : <KitText tone="text2" style={styles.none}>{t('scheduled.none')}</KitText>}
      </View>
    </View>
  );

  if (!data) return null;
  return (
    <View style={styles.body}>
      <Alert
        tone={data.match ? 'good' : 'warn'}
        title={data.match ? t('scheduled.match') : t('scheduled.mismatch')}
        actions={<Button small variant={data.match ? 'secondary' : 'primary'} label={fixing ? t('scheduled.fixing') : t('scheduled.fix')} loading={fixing} disabled={fixing} onPress={() => void fix()} testID="scheduled-fix" />}
        testID="scheduled-status"
      />
      {data.emptyReason ? (
        <KitText tone="text2">{t(`scheduled.empty.${data.emptyReason}`)}</KitText>
      ) : (
        <>
          {group(t('scheduled.today'), data.today, 'scheduled-today')}
          {group(t('scheduled.tomorrow'), data.tomorrow, 'scheduled-tomorrow')}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  group: { gap: 8 },
  card: { paddingHorizontal: 16, paddingVertical: 4 },
  line: { height: size.line },
  item: { minHeight: size.tap, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 4 },
  none: { paddingVertical: 12 },
  grow: { flex: 1 },
});

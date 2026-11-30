import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onWaterChanged } from '../lib/waterEvents';
import { emitRemindersChanged, onRemindersChanged, resyncReminders } from '../reminders';
import type { ListItem } from '../reminders/overview';
import { loadRemindersOverview, type RemindersOverview } from '../reminders/overviewData';
import { useTheme } from '../theme';

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Shows what the phone has queued, grouped Today and Tomorrow, and whether it matches the plan. */
export function ScheduledRemindersScreen({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
    if (!visible) return;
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
  }, [visible, load]);

  if (!visible) return null;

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

  const row = (item: ListItem) => {
    const time = hhmm(item.at);
    const label = t(item.snoozed ? 'scheduled.itemSnoozed' : 'scheduled.item', { time, ml: item.ml });
    return (
      <View key={item.id} accessible accessibilityLabel={label} style={[styles.item, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, minHeight: theme.touchTarget }]}>
        <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('scheduled.item', { time, ml: item.ml })}</Text>
        {item.snoozed ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' }}>{t('scheduled.snoozed')}</Text> : null}
      </View>
    );
  };
  const group = (title: string, items: ListItem[]) => (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '700' }}>{title}</Text>
      {items.length ? items.map(row) : <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('scheduled.none')}</Text>}
    </View>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{t('scheduled.title')}</Text>
        {data ? (
          <ScrollView contentContainerStyle={styles.content}>
            <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '700' }}>
              {data.match ? `✓ ${t('scheduled.match')}` : `! ${t('scheduled.mismatch')}`}
            </Text>
            <Pressable onPress={() => void fix()} disabled={fixing} accessibilityRole="button" accessibilityState={{ disabled: fixing, busy: fixing }} accessibilityLabel={fixing ? t('scheduled.fixing') : t('scheduled.fix')} style={[styles.primary, { backgroundColor: theme.colors.primary, minHeight: theme.touchTarget, opacity: fixing ? 0.6 : 1 }]}>
              <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{fixing ? t('scheduled.fixing') : t('scheduled.fix')}</Text>
            </Pressable>
            {data.emptyReason ? (
              <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t(`scheduled.empty.${data.emptyReason}`)}</Text>
            ) : (
              <>
                {group(t('scheduled.today'), data.today)}
                {group(t('scheduled.tomorrow'), data.tomorrow)}
              </>
            )}
          </ScrollView>
        ) : <View style={{ flex: 1 }} />}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('scheduled.close')} style={[styles.close, { borderColor: theme.colors.border, minHeight: theme.touchTarget }]}>
          <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('scheduled.close')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 12 },
  content: { gap: 16, paddingBottom: 16 },
  group: { gap: 8 },
  item: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  primary: { borderRadius: 999, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  close: { borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});

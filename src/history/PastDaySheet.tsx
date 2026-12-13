// A past day, opened from History ("Open day", a search result, best or worst, a bar in Insights).
// Daily Log Next shows this as Home in past-day mode: the weekday, "Past day, 9 Dec 2026", History and Today,
// water that day, "Copy this day" and every entry. Entries can be changed for 30 days, as on History.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { getDailyGoal, getDb, type WaterLog } from '../db';
import { loadDiary } from '../db/diary';
import { Button, Card, Icons, KitText, ToastProvider, useToast } from '../components/kit';
import { EditLogSheet } from '../components/EditLogSheet';
import { useTheme } from '../theme';
import { useMotionEnabled } from '../theme/motion';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/copy';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../logic/dates';
import { canEdit } from '../logic/history';
import { LoggedCard, loggedRows, type LoggedRow } from '../home/LoggedCard';
import { emptyBundle, loadHistory, waterMl, type DayBundle } from './historyData';
import { EditEntrySheet } from './EditEntrySheet';
import { dayCopyText } from './dayCopy';
import { dateYear, weekdayLong } from './format';

type Props = { userId: string; dayKey: string | null; today: string; onClose: () => void; onToday: () => void };

export function PastDaySheet(props: Props) {
  const moving = useMotionEnabled();
  if (!props.dayKey) return null;
  return (
    <Modal visible animationType={moving ? 'slide' : 'none'} onRequestClose={props.onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <ToastProvider>
          <PastDay {...props} dayKey={props.dayKey} />
        </ToastProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function PastDay({ userId, dayKey, today, onClose, onToday }: Props & { dayKey: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { colors } = theme;
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [bundle, setBundle] = useState<DayBundle>(emptyBundle());
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [waterEdit, setWaterEdit] = useState<WaterLog | null>(null);
  const [edit, setEdit] = useState<{ row: LoggedRow | null; open: boolean; n: number }>({ row: null, open: false, n: 0 });

  const fetchDay = useCallback(() => getDb().then((db) => Promise.all([loadHistory(db, userId, dayKey, dayKey), getDailyGoal(db, userId)])), [dayKey, userId]);
  useEffect(() => {
    let live = true;
    const run = () => void fetchDay().then(([r, g]) => {
      if (!live) return;
      setBundle(r.days[dayKey] ?? emptyBundle());
      setGoal(g);
    });
    run();
    const offWater = onWaterChanged(run);
    const offDay = onDayChanged(run);
    return () => { live = false; offWater(); offDay(); };
  }, [fetchDay, dayKey]);

  const rows = useMemo(() => loggedRows(t, bundle), [t, bundle]);
  const ml = waterMl(bundle);
  const editable = canEdit(dayKey, today);
  const left = Math.max(0, goal - ml);

  const copy = async () => {
    const db = await getDb();
    const data = await loadDiary(db, userId, shiftKey(dayKey, -1), dayKey);
    const ok = await copyText(dayCopyText(data, dayKey, goal));
    if (ok) haptic.success();
    else haptic.warn();
    toast({ message: t(ok ? 'history.past.copied' : 'history.past.copyFail'), kind: ok ? 'success' : 'warning' });
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 48 }]} keyboardShouldPersistTaps="handled">
        <View testID="past-day">
          <KitText size="heading" role="display" header>{weekdayLong(i18n.language, dayKey)}</KitText>
          <KitText size="label" tone="text2">{t('history.past.sub', { date: dateYear(i18n.language, dayKey) })}</KitText>
        </View>
        <View style={styles.nav}>
          <Button small variant="secondary" icon={Icons.ClockCounterClockwise} label={t('history.past.history')} onPress={onClose} testID="past-history" />
          <Button small variant="secondary" icon={Icons.House} label={t('history.past.today')} onPress={onToday} testID="past-today" />
        </View>
        <Card testID="past-water">
          <KitText size="label" tone="text2">{t('history.past.water')}</KitText>
          <View style={styles.big}>
            <KitText size="hero" role="display" tabular>{ml}</KitText>
            <KitText size="subhead" role="bodySemi">{t('history.past.ml')}</KitText>
          </View>
          <KitText tone="text2">{left > 0 ? t('history.past.toGo', { left, goal }) : t('history.past.met', { goal })}</KitText>
        </Card>
        <Button full variant="secondary" icon={Icons.CopyIcon} label={t('history.past.copy')} onPress={() => void copy()} testID="past-copy" />
        {editable ? null : <KitText size="label" tone="text2">{t('history.past.viewOnly')}</KitText>}
        <LoggedCard
          userId={userId}
          rows={rows}
          title={t('history.past.entries')}
          subtitle={t('history.day.summary', { ml, count: rows.length })}
          emptyText={t('history.day.empty')}
          readOnly={!editable}
          onEditWater={setWaterEdit}
          onEditRow={(row) => setEdit((e) => ({ row, open: true, n: e.n + 1 }))}
          testID="past-logged"
        />
      </ScrollView>
      <EditLogSheet log={waterEdit} userId={userId} onClose={() => setWaterEdit(null)} onChanged={() => emitDayChanged()} />
      <EditEntrySheet key={edit.n} userId={userId} row={edit.row} day={dayKey} visible={edit.open} onClose={() => setEdit((e) => ({ ...e, open: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: 16, gap: 16 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
});

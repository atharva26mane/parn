import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteEntry, getDb, groupTodosByDay, listPlanTodos, listReminders, restoreEntry, setTodoDone, type CustomReminder, type TodoRow } from '../db';
import { AddReminderSheet } from '../components/AddReminderSheet';
import { resyncCustomReminders } from '../reminders/customSync';
import { AddTodoSheet } from '../components/AddTodoSheet';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Checkbox } from '../components/ui/Checkbox';
import { Chip } from '../components/ui/Chip';
import { showToast } from '../components/ui/toast';
import { ScheduledRemindersScreen } from './ScheduledRemindersScreen';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { useTheme } from '../theme';

type Segment = 'todos' | 'reminders' | 'routines';

/** Plan tab: to-dos grouped by day (tick with undo, long-press to delete with undo), water reminders, routines later. */
export function PlanScreen({ userId, language }: { userId: string; language: string }) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const [segment, setSegment] = useState<Segment>('todos');
  const [rows, setRows] = useState<TodoRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [reminderAddOpen, setReminderAddOpen] = useState(false);

  const load = useCallback(async () => {
    const db = await getDb();
    setRows(await listPlanTodos(db, userId, today));
    setReminders(await listReminders(db, userId));
  }, [userId, today]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => onWaterChanged(() => void load()), [load]);

  const dayLabel = (day: string) => {
    if (day === today) return t('planTab.today');
    if (day === shiftKey(today, 1)) return t('planTab.tomorrow');
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(language === 'en' ? 'en-IN' : `${language}-IN`, { weekday: 'short', day: 'numeric', month: 'short' });
  };

  async function toggle(r: TodoRow) {
    const db = await getDb();
    const next = r.done !== 1;
    await setTodoDone(db, userId, r.id, next);
    await load();
    if (next) showToast('success', t('planTab.doneToast'), { label: t('planTab.undo'), onPress: () => void setTodoDone(db, userId, r.id, false).then(load) });
  }

  function askDelete(r: TodoRow) {
    Alert.alert(t('planTab.deleteTitle'), r.title, [
      { text: t('planTab.keep'), style: 'cancel' },
      { text: t('planTab.delete'), style: 'destructive', onPress: () => void (async () => {
        const db = await getDb();
        await deleteEntry(db, userId, 'todos', r.id);
        await load();
        showToast('info', t('planTab.deleted'), { label: t('planTab.undo'), onPress: () => void restoreEntry(db, userId, 'todos', r.id).then(load) });
      })() },
    ]);
  }

  function askDeleteReminder(r: CustomReminder) {
    Alert.alert(t('customReminder.deleteTitle'), r.title, [
      { text: t('planTab.keep'), style: 'cancel' },
      { text: t('planTab.delete'), style: 'destructive', onPress: () => void (async () => {
        const db = await getDb();
        await deleteEntry(db, userId, 'reminders', r.id);
        await resyncCustomReminders(userId).catch(() => undefined);
        await load();
        showToast('info', t('customReminder.deleted'), { label: t('planTab.undo'), onPress: () => void restoreEntry(db, userId, 'reminders', r.id).then(() => resyncCustomReminders(userId)).then(load) });
      })() },
    ]);
  }

  const groups = groupTodosByDay(rows, today);
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 16 }]}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('heading'), fontWeight: '700' }}>{t('planTab.tab')}</Text>
      <View accessibilityRole="tablist" style={styles.segments}>
        {(['todos', 'reminders', 'routines'] as Segment[]).map((s) => <Chip key={s} label={t(`planTab.${s}`)} selected={segment === s} onPress={() => setSegment(s)} />)}
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {segment === 'todos' ? (
          groups.length === 0 ? <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('planTab.emptyTodos')}</Text> : groups.map((g) => (
            <View key={g.day} style={styles.group}>
              <Text accessibilityRole="header" style={{ color: g.day === today ? colors.primary : colors.text, fontSize: font('heading'), fontWeight: '800' }}>{dayLabel(g.day)}</Text>
              <Card style={styles.card}>
                {g.rows.map((r) => (
                  <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: r.done === 1 }} accessibilityLabel={t(r.done === 1 ? 'todo.untick' : 'todo.tick', { title: r.title })} accessibilityHint={t('planTab.deleteHint')} onPress={() => void toggle(r)} onLongPress={() => askDelete(r)} style={styles.row}>
                    <Checkbox checked={r.done === 1} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: r.done === 1 ? colors.muted : colors.text, fontSize: font('body'), fontWeight: '600', textDecorationLine: r.done === 1 ? 'line-through' : 'none' }}>{r.title}</Text>
                      {r.carried ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t('todo.carried')}</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </Card>
            </View>
          ))
        ) : null}
        {segment === 'reminders' ? (
          <>
          <Text accessibilityRole="header" style={{ color: colors.muted, fontSize: font('caption'), fontWeight: '700' }}>{t('customReminder.list')}</Text>
          <Card style={styles.card}>
            {reminders.length === 0 ? <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('customReminder.none')}</Text> : reminders.map((r) => (
              <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={t('customReminder.row', { title: r.title, time: r.time, repeat: t(`customReminder.${r.repeat}`) })} accessibilityHint={t('planTab.deleteHint')} onLongPress={() => askDeleteReminder(r)} style={styles.row}>
                <Text style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', minWidth: 64 }}>{r.time}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: font('body') }}>{r.title}</Text>
                  <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t(`customReminder.${r.repeat}`)}</Text>
                </View>
              </Pressable>
            ))}
          </Card>
          <Card style={styles.card}>
            <Text style={{ color: colors.text, fontSize: font('body') }}>{t('planTab.remindersHelp')}</Text>
            <Button variant="secondary" label={t('planTab.remindersOpen')} onPress={() => setRemindersOpen(true)} />
          </Card>
          </>
        ) : null}
        {segment === 'routines' ? <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('planTab.routinesSoon')}</Text> : null}
      </ScrollView>
      {segment === 'todos' ? <Button label={`+  ${t('planTab.add')}`} accessibilityLabel={t('planTab.add')} onPress={() => setAddOpen(true)} style={[styles.add, { borderRadius: radius.pill }]} /> : null}
      {segment === 'reminders' ? <Button label={t('customReminder.add')} onPress={() => setReminderAddOpen(true)} style={styles.add} /> : null}
      <AddReminderSheet visible={reminderAddOpen} userId={userId} onClose={() => setReminderAddOpen(false)} onSaved={() => void load()} />
      <AddTodoSheet visible={addOpen} userId={userId} onClose={() => setAddOpen(false)} onSaved={() => void load()} />
      <ScheduledRemindersScreen visible={remindersOpen} userId={userId} onClose={() => setRemindersOpen(false)} />
    </View>
  );
}
const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: 20, gap: 12 }, segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, list: { gap: 16, paddingBottom: 24 }, group: { gap: 6 }, card: { gap: 4 }, row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }, add: { marginBottom: 12 } });

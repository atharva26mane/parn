import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  canEdit, dayTotalsBetween, deleteEntry, getCheckIn, getDailyGoal, getDb, listActivityForDay, listBodySignalsForDay, listFoodForDay,
  listLogsForDay, listNotesForDay, listSupplementsForDay, listTodosForDay, restoreEntry, type Note, type SupplementLog, type ActivityLog, type BodySignal, type CheckIn, type DailyLogTable, type FoodLog, type Todo, type WaterLog,
} from '../db';
import { summaryLine } from '../checkin/summaryText';
import { LogRow } from '../components/LogRow';
import { EditLogSheet } from '../components/EditLogSheet';
import { EditEntrySheet, type EditTarget } from '../components/EditEntrySheet';
import { Card } from '../components/ui/Card';
import { showToast } from '../components/ui/toast';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML, shiftKey } from '../lib/water';
import { summarizeWeek, weekKeys } from '../lib/week';

const MAX_WEEKS_BACK = 12;
type Day = { water: WaterLog[]; food: FoodLog[]; supplements: SupplementLog[]; notes: Note[]; activity: ActivityLog[]; body: BodySignal[]; todos: Todo[]; checkIn: CheckIn | null };
const EMPTY: Day = { water: [], food: [], supplements: [], notes: [], activity: [], body: [], todos: [], checkIn: null };

async function loadHistory(userId: string, end: string, selected: string): Promise<{ totals: Record<string, number>; goal: number; day: Day }> {
  const db = await getDb();
  const k = weekKeys(end);
  const [totals, goal, water, food, activity, body, todos, checkIn, supplements, notes] = await Promise.all([
    dayTotalsBetween(db, userId, k[0], k[6]), getDailyGoal(db, userId),
    listLogsForDay(db, userId, selected), listFoodForDay(db, userId, selected), listActivityForDay(db, userId, selected),
    listBodySignalsForDay(db, userId, selected), listTodosForDay(db, userId, selected), getCheckIn(db, userId, selected),
    listSupplementsForDay(db, userId, selected), listNotesForDay(db, userId, selected),
  ]);
  return { totals, goal, day: { water, food, supplements, notes, activity, body, todos, checkIn } };
}

/** History: a week strip with goal marks, a week-at-a-glance card, and the chosen day's logs by section. */
export function HistoryScreen({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const [weeksBack, setWeeksBack] = useState(0);
  const [selected, setSelected] = useState(today);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [day, setDay] = useState<Day>(EMPTY);
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [editEntry, setEditEntry] = useState<EditTarget | null>(null);

  const end = useMemo(() => shiftKey(today, -7 * weeksBack), [today, weeksBack]);
  const keys = weekKeys(end);

  const load = useCallback(async () => {
    const data = await loadHistory(userId, end, selected);
    setTotals(data.totals);
    setGoal(data.goal);
    setDay(data.day);
  }, [userId, end, selected]);

  useEffect(() => onWaterChanged(() => void load()), [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const label = (key: string, opts: Intl.DateTimeFormatOptions) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, opts);
  };
  const week = summarizeWeek(keys, totals, goal, today);
  const dayTotal = day.water.reduce((s, w) => s + w.amount_ml, 0);

  function askDelete(table: DailyLogTable, id: string, loggedAt: string) {
    if (!canEdit({ logged_at: loggedAt })) return;
    Alert.alert(t('history.deleteTitle'), '', [
      { text: t('history.keep'), style: 'cancel' },
      { text: t('history.delete'), style: 'destructive', onPress: () => void (async () => {
        const db = await getDb();
        await deleteEntry(db, userId, table, id);
        await load();
        showToast('info', t('history.deleted'), { label: t('history.undo'), onPress: () => void restoreEntry(db, userId, table, id).then(load) });
      })() },
    ]);
  }

  const section = (title: string, rows: { key: string; text: string; table?: DailyLogTable; id?: string; at?: string; edit?: EditTarget }[]) => (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('body'), fontWeight: '700' }}>{title}</Text>
      {rows.length === 0 ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t('history.none')}</Text> : rows.map((r) => (
        <Pressable key={r.key} accessibilityRole={r.table ? 'button' : 'text'} accessibilityHint={r.table ? t(r.edit ? 'editEntry.tapHint' : 'history.deleteHint') : undefined} disabled={!r.table} onPress={() => r.edit && r.at && canEdit({ logged_at: r.at }) && setEditEntry(r.edit)} onLongPress={() => r.table && r.id && r.at && askDelete(r.table, r.id, r.at)} style={styles.line}>
          <Text style={{ color: colors.text, fontSize: font('body') }}>{r.text}</Text>
        </Pressable>
      ))}
    </Card>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 16 }]}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('heading'), fontWeight: '700' }}>{t('history.title')}</Text>
      <View style={styles.strip}>
        <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('history.prevWeek')} disabled={weeksBack >= MAX_WEEKS_BACK} onPress={() => { setWeeksBack((w) => w + 1); setSelected(shiftKey(end, -7)); }}><Text style={{ color: colors.primaryDark, fontSize: font('title') }}>‹</Text></Pressable>
        {keys.map((k) => {
          const met = (totals[k] ?? 0) >= goal;
          const isSel = k === selected;
          const future = k > today;
          return (
            <Pressable key={k} disabled={future} accessibilityRole="button" accessibilityState={{ selected: isSel, disabled: future }} accessibilityLabel={t('history.dayLabel', { day: label(k, { weekday: 'long', day: 'numeric', month: 'long' }), total: totals[k] ?? 0, status: t(met ? 'history.met' : 'history.notMet') })} onPress={() => setSelected(k)} style={[styles.day, { borderRadius: radius.md, backgroundColor: isSel ? colors.primarySoft : 'transparent', borderColor: isSel ? colors.primary : 'transparent', opacity: future ? 0.4 : 1 }]}>
              <Text style={{ color: colors.muted, fontSize: font('caption') }}>{label(k, { weekday: 'narrow' })}</Text>
              <Text style={{ color: colors.text, fontSize: font('body'), fontWeight: isSel ? '700' : '500' }}>{Number(k.slice(8))}</Text>
              <Text style={{ color: met ? colors.primary : colors.border, fontSize: font('caption') }}>{met ? '●' : '○'}</Text>
            </Pressable>
          );
        })}
        <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('history.nextWeek')} disabled={weeksBack === 0} onPress={() => { setWeeksBack((w) => w - 1); setSelected(weeksBack === 1 ? today : shiftKey(end, 7)); }}><Text style={{ color: weeksBack === 0 ? colors.border : colors.primaryDark, fontSize: font('title') }}>›</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        <Card style={styles.card}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('body'), fontWeight: '700' }}>{t('history.weekTitle')}</Text>
          <Text style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{t('history.weekGoal', { met: week.met, days: week.days })}</Text>
          <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('history.weekAvg', { ml: week.averageMl })} · {t('history.weekTotal', { ml: week.totalMl })}</Text>
          {week.best ? <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('history.weekBest', { day: label(week.best.day, { weekday: 'long' }), ml: week.best.ml })}</Text> : null}
        </Card>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{selected === today ? t('history.today') : label(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
        <Card style={styles.card}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('body'), fontWeight: '700' }}>{t('history.water')} · {t('water.goal', { total: dayTotal, goal })}</Text>
          {day.water.length === 0 ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t('history.none')}</Text> : [...day.water].reverse().map((log) => <LogRow key={log.id} log={log} editable={canEdit(log)} onPress={setEditing} />)}
        </Card>
        {section(t('history.meals'), day.food.map((f) => ({ key: f.id, text: `${t('history.mealRow', { meal: t(`food.${f.meal}`), text: f.text })}${f.late ? ` (${t('history.late')})` : ''}`, table: 'food_logs', id: f.id, at: f.logged_at, edit: { id: f.id, start: { table: 'food_logs', text: f.text, meal: f.meal } } })))}
        {day.supplements.length > 0 ? section(t('history.supplements'), day.supplements.map((s) => ({ key: s.id, text: s.dose ? `${s.name} · ${s.dose}` : s.name, table: 'supplement_logs', id: s.id, at: s.logged_at, edit: { id: s.id, start: { table: 'supplement_logs', name: s.name, dose: s.dose ?? '' } } }))) : null}
        {day.notes.length > 0 ? section(t('history.notes'), day.notes.map((n) => ({ key: n.id, text: n.text, table: 'notes', id: n.id, at: n.logged_at, edit: { id: n.id, start: { table: 'notes', text: n.text } } }))) : null}
        {section(t('history.activity'), day.activity.map((a) => ({ key: a.id, text: t('history.activityRow', { kind: t(`activity.${a.kind}`), min: a.minutes }), table: 'activity_logs', id: a.id, at: a.logged_at, edit: { id: a.id, start: { table: 'activity_logs', kind: a.kind, minutes: a.minutes } } })))}
        {day.body.length > 0 ? section(t('history.body'), day.body.map((b) => ({ key: b.id, text: `${t(`body.${b.signal}`)}: ${t(`body.${b.signal}${b.level}`)}`, table: 'body_signals', id: b.id, at: b.logged_at }))) : null}
        {section(t('history.todos'), day.todos.map((td) => ({ key: td.id, text: `${td.done === 1 ? '✓' : '○'} ${td.title}` })))}
        {summaryLine(t, day.checkIn) ? section(t('history.checkin'), [{ key: 'c', text: summaryLine(t, day.checkIn) as string }]) : null}
      </ScrollView>
      <EditEntrySheet target={editEntry} userId={userId} onClose={() => setEditEntry(null)} />
      <EditLogSheet log={editing} userId={userId} onClose={() => setEditing(null)} onChanged={() => void load()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, gap: 12 },
  strip: { flexDirection: 'row', alignItems: 'center' },
  day: { flex: 1, minHeight: 64, minWidth: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, gap: 2 },
  list: { gap: 12, paddingBottom: 32 },
  card: { gap: 6 },
  arrow: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  line: { minHeight: 44, justifyContent: 'center' },
});

import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canEdit, getDb, type WaterLog } from '../db';
import { summaryLine } from '../checkin/summaryText';
import { EditEntrySheet, type Entry } from '../components/EditEntrySheet';
import { EditLogSheet } from '../components/EditLogSheet';
import { LogRow } from '../components/LogRow';
import { dayHasContent, HISTORY_FILTERS, loadHistory, type HistoryData, type HistoryDay, type HistoryFilter } from '../lib/historyData';
import { onDataChanged } from '../lib/dataEvents';
import { useTodayKey } from '../lib/useTodayKey';
import { formatDate, shiftKey } from '../lib/water';
import { useTheme } from '../theme';

const HISTORY_DAYS = 30;

function EntryRow({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.entry, { borderColor: theme.colors.border }]}>
      <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{text}</Text>
    </Pressable>
  );
}

/** Newest first. Every day shows all categories together; the chips narrow it to one. Edit and delete for 30 days. */
export function HistoryScreen({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [data, setData] = useState<HistoryData>({ goal: 0, days: [] });
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [jumpKey, setJumpKey] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [waterEdit, setWaterEdit] = useState<WaterLog | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);

  const load = useCallback(async () => {
    const keys = jumpKey ? [jumpKey] : Array.from({ length: HISTORY_DAYS }, (_, i) => shiftKey(todayKey, -i));
    setData(await loadHistory(await getDb(), userId, keys));
  }, [userId, todayKey, jumpKey]);

  useEffect(() => onDataChanged(() => void load()), [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function dayLabel(key: string): string {
    if (key === todayKey) return t('history.today');
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', year: jumpKey ? 'numeric' : undefined });
  }

  const show = (d: HistoryDay) => filter === 'all' || dayHasContent(d, filter);
  const has = (f: HistoryFilter) => filter === 'all' || filter === f;
  const days = data.days.filter(show);

  function renderDay(d: HistoryDay) {
    const reached = d.waterTotal >= data.goal;
    const empty = !dayHasContent(d, 'all');
    const checkIn = d.checkIn && d.checkIn.status !== 'in_progress' ? summaryLine(t, d.checkIn) : null;
    const sub = { color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' as const };
    return (
      <View key={d.key} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{dayLabel(d.key)}</Text>
        {empty ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('history.nothing')}</Text> : null}
        {has('water') && (d.water.length > 0 || filter === 'all') ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.water')}</Text>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.goal', { total: d.waterTotal, goal: data.goal })} {reached ? t('water.goalReached') : d.water.length === 0 ? t('history.noLogs') : t('history.goalNotReached')}</Text>
            {[...d.water].reverse().map((l) => <LogRow key={l.id} log={l} editable={canEdit(l)} onPress={setWaterEdit} />)}
          </View>
        ) : null}
        {has('food') && d.food.length > 0 ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.food')}</Text>
            {d.food.map((f) => <EntryRow key={f.id} text={`${t(`food.meals.${f.meal}`)}${f.late ? ` (${t('food.late')})` : ''}: ${f.text}`} label={t('home.editEntry', { text: f.text })} onPress={() => setEntry({ kind: 'food', row: f })} />)}
          </View>
        ) : null}
        {has('supplements') && d.supplements.length > 0 ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.supplements')}</Text>
            {d.supplements.map((s) => <EntryRow key={s.id} text={s.dose ? `${s.name}, ${s.dose}` : s.name} label={t('home.editEntry', { text: s.name })} onPress={() => setEntry({ kind: 'supplement', row: s })} />)}
          </View>
        ) : null}
        {has('notes') && d.notes.length > 0 ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.notes')}</Text>
            {d.notes.map((n) => <EntryRow key={n.id} text={n.text} label={t('home.editEntry', { text: n.text })} onPress={() => setEntry({ kind: 'note', row: n })} />)}
          </View>
        ) : null}
        {has('todos') && d.todos.length > 0 ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.todos')}</Text>
            {d.todos.map((td) => <EntryRow key={td.id} text={`${td.done ? '\u2713' : '\u25CB'} ${td.title} (${t(td.done ? 'history.todoDone' : 'history.todoOpen')})`} label={t('home.editEntry', { text: td.title })} onPress={() => setEntry({ kind: 'todo', row: td })} />)}
          </View>
        ) : null}
        {has('checkin') && checkIn ? (
          <View style={styles.group}>
            <Text style={sub}>{t('history.sections.checkin')}</Text>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{checkIn}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), flex: 1 }}>{t('history.title')}</Text>
        <Pressable onPress={() => setCalendarOpen(true)} accessibilityRole="button" accessibilityLabel={t('history.calendar')} style={[styles.calendar, { borderColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 48) }]}>
          <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('history.calendar')}</Text>
        </Pressable>
      </View>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{jumpKey ? t('history.jumped') : t('history.subtitle')}</Text>
      {jumpKey ? (
        <Pressable onPress={() => setJumpKey(null)} accessibilityRole="button" accessibilityLabel={t('history.back')} style={styles.link}>
          <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('history.back')}</Text>
        </Pressable>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {HISTORY_FILTERS.map((f) => {
          const on = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t(`history.filters.${f}`)}
              style={[styles.chip, { borderColor: on ? theme.colors.primary : theme.colors.border, backgroundColor: on ? theme.colors.primary : theme.colors.surface, borderWidth: on ? 3 : 1, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 44) }]}
            >
              <Text style={{ color: on ? theme.colors.onPrimary : theme.colors.text, fontSize: theme.font('body'), fontWeight: on ? '800' : '600' }}>{on ? `\u2713 ${t(`history.filters.${f}`)}` : t(`history.filters.${f}`)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <ScrollView contentContainerStyle={styles.list}>
        {days.length === 0 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('history.noMatch')}</Text> : days.map(renderDay)}
      </ScrollView>
      {calendarOpen ? (
        <DateTimePicker
          value={jumpKey ? new Date(`${jumpKey}T12:00:00`) : new Date()}
          mode="date"
          maximumDate={new Date()}
          onChange={(event, date) => {
            setCalendarOpen(false);
            if (event.type === 'set' && date) setJumpKey(formatDate(date));
          }}
        />
      ) : null}
      <EditLogSheet log={waterEdit} userId={userId} onClose={() => setWaterEdit(null)} onChanged={() => void load()} />
      <EditEntrySheet entry={entry} userId={userId} onClose={() => setEntry(null)} onChanged={() => void load()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  calendar: { borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  link: { minHeight: 44, justifyContent: 'center' },
  filters: { gap: 8, paddingVertical: 4 },
  chip: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  list: { gap: 12, paddingBottom: 32 },
  card: { borderWidth: 1, padding: 16, gap: 10 },
  group: { gap: 4 },
  entry: { minHeight: 48, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
});

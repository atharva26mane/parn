// Everything logged today, newest first, in one list. Tap a drink to change it; swipe any row to delete it (5-second undo).
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { canEdit, deleteEntry, getDb, restoreEntry, restoreLog, type ActivityLog, type BodySignal, type DailyLogTable, type Entry, type FoodLog, type Note, type SupplementLog, type Todo, type WaterLog } from '../db';
import { Card, Icons, KitText, SwipeRow, Tappable, useToast } from '../components/kit';
import { size } from '../theme/tokens';
import type { Icon } from '../components/kit/icons';
import { removeWellbeing, restoreWellbeing, type FeelRow, type SleepRecord } from '../db/wellbeing';
import { signalNote, sleepTitle } from '../add/describe';
import type { SignalAnswers } from '../logic/trackSignal';
import type { Palette } from '../theme/palettes';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { removeWater } from '../lib/waterActions';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme';
import { useMotionEnabled } from '../theme/motion';

/** What kind of entry a row is, for History's search filter and calendar dots. */
export type EntryCat = 'water' | 'food' | 'meds' | 'move' | 'note' | 'sleep' | 'feel' | 'todo';
export const ENTRY_CATS: readonly EntryCat[] = ['water', 'food', 'meds', 'move', 'note', 'sleep', 'feel', 'todo'];

export type LoggedRow = {
  key: string; at: string; title: string; icon: Icon; color: keyof Palette; cat: EntryCat;
  table: DailyLogTable | 'water_logs' | 'sleep_logs' | 'feel_logs'; id: string;
  water?: WaterLog; food?: FoodLog; med?: SupplementLog; activity?: ActivityLog; note?: Note; sleep?: SleepRecord; entry?: Entry;
};

export type LoggedInput = { water: WaterLog[]; food: FoodLog[]; meds: SupplementLog[]; activity: ActivityLog[]; notes: Note[]; entries?: Entry[]; sleep?: SleepRecord | null; feel?: FeelRow[]; urine?: BodySignal[]; todosDone?: Todo[] };

export function loggedRows(t: TFunction, d: LoggedInput): LoggedRow[] {
  const rows: LoggedRow[] = [
    ...d.water.map((w): LoggedRow => ({ key: `w${w.id}`, at: w.logged_at, title: t('home.logged.water', { ml: w.amount_ml }), icon: Icons.Drop, color: 'catWater', cat: 'water', table: 'water_logs', id: w.id, water: w })),
    ...d.food.map((f): LoggedRow => ({ key: `f${f.id}`, at: f.logged_at, title: t('home.logged.food', { meal: t(`home.meal.${f.meal}`), text: f.text }), icon: Icons.ForkKnife, color: 'catFood', cat: 'food', table: 'food_logs', id: f.id, food: f })),
    ...d.meds.map((m): LoggedRow => ({ key: `m${m.id}`, at: m.logged_at, title: m.dose ? t('home.logged.medDose', { name: m.name, dose: m.dose }) : m.name, icon: Icons.Pill, color: 'catMeds', cat: 'meds', table: 'supplement_logs', id: m.id, med: m })),
    ...d.activity.map((a): LoggedRow => ({ key: `a${a.id}`, at: a.logged_at, title: t('home.logged.activity', { kind: t(`home.activity.${a.kind}`), minutes: a.minutes }), icon: Icons.Walk, color: 'catMove', cat: 'move', table: 'activity_logs', id: a.id, activity: a })),
    ...d.notes.map((n): LoggedRow => ({ key: `n${n.id}`, at: n.logged_at, title: n.text, icon: Icons.NoteIcon, color: 'catMood', cat: 'note', table: 'notes', id: n.id, note: n })),
    ...(d.entries ?? []).map((e): LoggedRow => {
      const look = LINE_LOOK[e.cat] ?? LINE_LOOK.other;
      return { key: `e${e.id}`, at: lineAt(e).toISOString(), title: t('home.logged.line', { cat: t(`categories.${e.cat}.name`, { defaultValue: e.cat }), text: e.text }), icon: look.icon, color: look.color, cat: look.cat, table: 'entries', id: e.id, entry: e };
    }),
    ...(d.feel ?? []).map((f): LoggedRow => ({ key: `h${f.id}`, at: f.logged_at, title: signalNote(t, parseAnswers(f.answers)), icon: Icons.Heartbeat, color: 'catMood', cat: 'feel', table: 'feel_logs', id: f.id })),
    ...(d.urine ?? []).map((u): LoggedRow => ({ key: `u${u.id}`, at: u.logged_at, title: t('home.logged.urine', { level: t(`waterScreen.urine.level.${u.level}`) }), icon: Icons.Drop, color: 'catMood', cat: 'feel', table: 'body_signals', id: u.id })),
    ...(d.todosDone ?? []).map((x): LoggedRow => ({ key: `t${x.id}`, at: x.done_at ?? x.updated_at, title: t('history.todoDone', { title: x.title }), icon: Icons.ListChecks, color: 'good', cat: 'todo', table: 'todos', id: x.id })),
  ];
  if (d.sleep) rows.push({ key: `s${d.sleep.id}`, at: d.sleep.savedAt, title: sleepTitle(t, d.sleep), icon: Icons.Moon, color: 'catSleep', cat: 'sleep', table: 'sleep_logs', id: d.sleep.id, sleep: d.sleep });
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** How a category line from Add entry shows in a list. */
const LINE_LOOK: Record<string, { icon: Icon; color: keyof Palette; cat: EntryCat }> = {
  symptoms: { icon: Icons.Thermometer, color: 'catBody', cat: 'feel' },
  sleep: { icon: Icons.Moon, color: 'catSleep', cat: 'sleep' },
  weight: { icon: Icons.Scales, color: 'accent', cat: 'note' },
  fibre: { icon: Icons.Leaf, color: 'catMove', cat: 'meds' },
  gudlax: { icon: Icons.Pill, color: 'catMeds', cat: 'meds' },
  stool: { icon: Icons.NoteIcon, color: 'catFood', cat: 'note' },
  other: { icon: Icons.NoteIcon, color: 'accent', cat: 'note' },
};

/** A line's moment: its time on its day (before 4 AM belongs to the day before). */
export function lineAt(e: Pick<Entry, 'day_key' | 'time'>): Date {
  const [y, m, d] = e.day_key.split('-').map(Number);
  const [h, min] = e.time.split(':').map(Number);
  return new Date(y, m - 1, d + (h < 4 ? 1 : 0), h, min);
}

function parseAnswers(raw: string): SignalAnswers {
  try {
    return JSON.parse(raw) as SignalAnswers;
  } catch {
    return {};
  }
}

/** Rows that open an edit sheet when tapped (water opens its own sheet). */
export const EDITABLE_TABLES: readonly LoggedRow['table'][] = ['food_logs', 'supplement_logs', 'activity_logs', 'notes', 'sleep_logs', 'entries'];

/**
 * Rows new since the last draw that get DLN's slide-in flash (DayCards freshIds): not on the first draw, at most 3,
 * and not when the whole list changed (another day opened).
 */
export function freshKeys(prev: readonly string[] | null, ids: readonly string[]): string[] {
  if (prev === null) return [];
  const fresh = ids.filter((id) => !prev.includes(id));
  if (!fresh.length || fresh.length > 3) return [];
  if (prev.length && !ids.some((id) => prev.includes(id))) return [];
  return fresh;
}

/** DLN's flash: from the water blue at 0.55 to clear (--c-rgb-143-208-242-0p5). */
const FLASH = ['rgba(143,208,242,0.55)', 'rgba(143,208,242,0)'] as const;
/** DLN: 0.9 s, power3.out. */
const FLASH_MS = 900;

/** A new row slides in from 14 px left and fades in while its background fades from blue. Still with motion off. */
function FlashRow({ flash, children }: { flash: boolean; children: ReactNode }) {
  const animate = useMotionEnabled();
  const go = flash && animate;
  const p = useSharedValue(go ? 0 : 1);
  useEffect(() => {
    if (go) p.set(withTiming(1, { duration: FLASH_MS, easing: Easing.out(Easing.cubic) }));
  }, [go, p]);
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return v >= 1 ? { opacity: 1, transform: [{ translateX: 0 }] } : { opacity: v, transform: [{ translateX: -14 * (1 - v) }], backgroundColor: interpolateColor(v, [0, 1], [FLASH[0], FLASH[1]]) };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

type CardProps = {
  userId: string;
  rows: LoggedRow[];
  onEditWater: (log: WaterLog) => void;
  /** Tap a food, medicine, activity, note or sleep row to change it. */
  onEditRow?: (row: LoggedRow) => void;
  title?: string;
  subtitle?: string;
  emptyText?: string;
  /** Older than 30 days: rows can be read, not changed. */
  readOnly?: boolean;
  testID?: string;
};

export function LoggedCard({ userId, rows, onEditWater, onEditRow, title, subtitle, emptyText, readOnly, testID = 'home-logged' }: CardProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, radius } = useTheme();
  // Which rows are new since the last draw (React's "previous value" pattern).
  const ids = rows.map((r) => r.key);
  const idsKey = ids.join('|');
  const [prev, setPrev] = useState<{ key: string; list: string[] } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  if (prev?.key !== idsKey) {
    setFresh(freshKeys(prev ? prev.list : null, ids));
    setPrev({ key: idsKey, list: ids });
  }

  async function remove(row: LoggedRow) {
    const db = await getDb();
    if (row.table === 'water_logs') {
      await removeWater(userId, row.id);
      toast({ message: t('home.logged.deleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreLog(db, userId, row.id).then(emitWaterChanged) });
      return;
    }
    if (row.table === 'sleep_logs' || row.table === 'feel_logs') {
      const local = row.table;
      await removeWellbeing(db, userId, local, row.id);
      emitWaterChanged(); // sleep and How I feel change the water plan
      toast({ message: t('home.logged.deleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreWellbeing(db, userId, local, row.id).then(emitWaterChanged) });
      return;
    }
    const table = row.table;
    // A urine visit changes the water plan and the bottle steps too.
    const changed = table === 'body_signals' ? () => { emitDayChanged(); emitWaterChanged(); } : emitDayChanged;
    await deleteEntry(db, userId, table, row.id);
    changed();
    toast({ message: t('home.logged.deleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreEntry(db, userId, table, row.id).then(changed) });
  }

  return (
    <Card title={title ?? t('home.logged.title')} testID={testID}>
      {subtitle ? <KitText size="label" tone="text2" tabular>{subtitle}</KitText> : null}
      {rows.length === 0 ? <KitText tone="text2">{emptyText ?? t('home.logged.empty')}</KitText> : null}
      {/* One list: rows sit right under each other with a thin line between them (DLN .ds-swipe-list), not 12 apart plus a
          divider's 24. */}
      {rows.length ? <View>{rows.map((row, i) => {
        const time = formatTime(new Date(row.at));
        const waterEdit = !readOnly && row.water ? canEdit(row.water) : false;
        const rowEdit = !readOnly && !row.water && !!onEditRow && EDITABLE_TABLES.includes(row.table);
        const content = (
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
              <row.icon color={colors[row.color]} weight="fill" />
            </View>
            <KitText style={styles.grow}>{row.title}</KitText>
            <KitText size="label" tone="text2" tabular>{time}</KitText>
          </View>
        );
        return (
          <FlashRow key={row.key} flash={fresh.includes(row.key)}>
            {i ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
            {readOnly ? content : (
              <SwipeRow label={row.title} onEdit={row.water && waterEdit ? () => row.water && onEditWater(row.water) : rowEdit ? () => onEditRow?.(row) : undefined} onDelete={() => void remove(row)}>
                {row.water && waterEdit ? (
                  <Tappable label={t('water.rowEditLabel', { ml: row.water.amount_ml, time })} onPress={() => row.water && onEditWater(row.water)} pressedStyle={{ backgroundColor: colors.surface2 }} style={{ borderRadius: radius.md }}>
                    {content}
                  </Tappable>
                ) : rowEdit ? (
                  <Tappable label={t('history.editRowLabel', { title: row.title, time })} onPress={() => onEditRow?.(row)} pressedStyle={{ backgroundColor: colors.surface2 }} style={{ borderRadius: radius.md }} testID={`row-edit-${row.key}`}>
                    {content}
                  </Tappable>
                ) : content}
              </SwipeRow>
            )}
          </FlashRow>
        );
      })}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 4 },
  // The line starts after the round icon (44) and its gap (12).
  line: { height: size.line, marginLeft: size.tap + 12 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});

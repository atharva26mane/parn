// History's picked day, as Daily Log Next's DayPanel: the day's lines in time order with "time · category" over the
// words, the habits and caffeine lines, the edit hint (or the view-only note) and one main button, "Open day" or
// "View day". Within 30 days a line opens its edit sheet on tap or a swipe right, and a swipe left deletes it with
// Undo; older days are view only and a line opens the day. Lines rise in when a day is picked, slide out when
// deleted, rise back on Undo and flash in when new.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Button, Card, KitText, SwipeRow, useToast } from '../components/kit';
import { canEdit as canEditLog, getDb, type WaterLog } from '../db';
import { loadDiary } from '../db/diary';
import { habitsOn } from '../dln/track/habits';
import type { CafDay } from '../dln/track/caffeine';
import { EDITABLE_TABLES, type LoggedRow } from '../home/LoggedCard';
import { onDayChanged } from '../lib/dayEvents';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../logic/dates';
import { canEdit } from '../logic/history';
import { useTheme } from '../theme';
import { useMotionEnabled } from '../theme/motion';
import { clock } from '../track/text';
import { cafSummary, getCafCutoff } from '../track/trackLogic';
import { tickKey, useTrack } from '../track/useTrack';
import { EntryLine, Rule, timeText } from './HistoryCards';
import { restoring } from './keep';
import { removeRow } from './removeRow';
import { FLASH_MS, closeUp, flashIn, leaveRow, riseIn, rowEnters, type RowEnter } from './rowMotion';
import { longDay } from './format';

/** Stagger between lines when a day is picked (Daily Log Next's enter(..., { stagger: 20 })). */
const STAGGER = 20;

export type DayExtras = { habits: { done: string[]; total: number } | null; caf: CafDay | null };

/** The habits due that day with the ones done, and that day's caffeine (Daily Log Next's DayExtras). */
export function useDayExtras(userId: string, day: string | null, today: string): DayExtras {
  const { data: track } = useTrack(userId, today);
  const [caf, setCaf] = useState<{ day: string; c: CafDay } | null>(null);
  const load = useCallback(async () => {
    if (!day) return;
    const db = await getDb();
    const [data, cutoff] = await Promise.all([loadDiary(db, userId, shiftKey(day, -1), day), getCafCutoff(db, userId)]);
    setCaf({ day, c: cafSummary(data, day, cutoff) });
  }, [day, userId]);
  useEffect(() => {
    void Promise.resolve().then(load);
    const offDay = onDayChanged(() => void load());
    const offWater = onWaterChanged(() => void load());
    return () => { offDay(); offWater(); };
  }, [load]);
  if (!day) return { habits: null, caf: null };
  const done = new Set(track.habits.filter((h) => track.ticks.has(tickKey(h.id, day))).map((h) => h.id));
  const hs = habitsOn(track.habits, done, day);
  return {
    habits: hs.length ? { done: hs.filter((x) => x.done).map((x) => x.h.name), total: hs.length } : null,
    caf: caf && caf.day === day && caf.c.cups ? caf.c : null,
  };
}

type Props = {
  userId: string;
  day: string;
  today: string;
  /** The day's lines, oldest first. */
  rows: LoggedRow[];
  ml: number;
  /** History has loaded once: lines that show after this are new. */
  ready: boolean;
  extras: DayExtras;
  onEditWater: (log: WaterLog) => void;
  onEditRow: (row: LoggedRow) => void;
  onOpen: () => void;
};

type Seen = { day: string | null; ready: boolean; keys: string[]; enters: Record<string, RowEnter>; leaving: string[] };

export function DayLines({ userId, day, today, rows, ml, ready, extras, onEditWater, onEditRow, onOpen }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const moving = useMotionEnabled();
  const editable = canEdit(day, today);
  const keys = rows.map((r) => r.key);
  const sig = keys.join('|');
  // How each line comes in is worked out once, when the lines change (React's "previous value" pattern).
  const [seen, setSeen] = useState<Seen>({ day: null, ready: false, keys: [], enters: {}, leaving: [] });
  if (seen.day !== day || seen.ready !== ready || seen.keys.join('|') !== sig) {
    const enters = rowEnters(seen, day, ready, keys, restoring);
    // A line stays marked as leaving for the change that takes it away (so the lines below close up), then drops off.
    setSeen({ day, ready, keys, enters, leaving: seen.day === day ? seen.leaving.filter((k) => seen.keys.includes(k) && enters[k] !== 'rise') : [] });
  }
  // Undo's rows have risen back in: forget them.
  useEffect(() => { for (const k of sig.split('|')) restoring.delete(k); }, [sig]);

  async function remove(row: LoggedRow) {
    // Mark the line first, so it slides out when the reload takes it away.
    setSeen((s) => ({ ...s, leaving: [...s.leaving, row.key] }));
    const undo = await removeRow(userId, row);
    toast({
      message: t('home.logged.deleted'),
      kind: 'warning',
      actionLabel: t('home.undo'),
      onAction: () => { restoring.add(row.key); void undo(); },
    });
  }

  const enterFor = (k: string, i: number) => {
    const e = seen.enters[k] ?? 'none';
    if (e === 'stagger') return riseIn(moving, i * STAGGER);
    if (e === 'rise') return riseIn(moving);
    if (e === 'flash') return flashIn(moving);
    return undefined;
  };
  const habits = extras.habits;
  const empty = rows.length === 0;

  return (
    <Card title={longDay(i18n.language, day)} testID="history-day">
      <View style={styles.subs}>
        <KitText size="label" tone="text2" tabular>{t('history.day.summary', { ml, count: rows.length })}</KitText>
        {habits ? (
          <KitText size="label" tone="text2">
            {habits.done.length ? t('history.day.habitsNames', { done: habits.done.length, total: habits.total, names: habits.done.join(', ') }) : t('history.day.habits', { done: 0, total: habits.total })}
          </KitText>
        ) : null}
        {extras.caf ? (
          <KitText size="label" tone="text2">{t('history.day.caf', { count: extras.caf.cups, time: clock(extras.caf.last || '00:00') })}</KitText>
        ) : null}
      </View>
      {empty ? <KitText size="label" tone="text2">{t('history.day.empty')}</KitText> : (
        <View>
          {rows.map((row, i) => (
            <Animated.View
              key={row.key}
              entering={enterFor(row.key, i)}
              exiting={seen.leaving.includes(row.key) ? leaveRow(moving) : undefined}
              layout={seen.leaving.length ? closeUp(moving) : undefined}
            >
              {i ? <Rule /> : null}
              <Line row={row} day={day} editable={editable} flash={moving && seen.enters[row.key] === 'flash'} onEditWater={onEditWater} onEditRow={onEditRow} onOpen={onOpen} onDelete={() => void remove(row)} />
            </Animated.View>
          ))}
        </View>
      )}
      {!empty && editable ? <KitText size="label" tone="text2" style={styles.hint}>{t('history.day.hint')}</KitText> : null}
      {editable ? null : <KitText size="label" tone="text2">{t('history.day.viewOnly')}</KitText>}
      <Button full label={t(editable ? 'history.day.open' : 'history.day.view')} onPress={onOpen} testID="history-open-day" />
    </Card>
  );
}

type LineProps = {
  row: LoggedRow;
  day: string;
  editable: boolean;
  flash: boolean;
  onEditWater: (log: WaterLog) => void;
  onEditRow: (row: LoggedRow) => void;
  onOpen: () => void;
  onDelete: () => void;
};

/** One line: tap or swipe right to edit, swipe left to delete; view only, a tap opens the day. */
function Line({ row, day, editable, flash, onEditWater, onEditRow, onOpen, onDelete }: LineProps) {
  const { t, i18n } = useTranslation();
  const time = timeText(row.at);
  const line = (onPress?: () => void, label?: string, testID?: string) => <EntryLine time={time} cat={row.cat} text={row.title} onPress={onPress} label={label} testID={testID} />;
  if (!editable) return line(onOpen, t('history.day.rowLabel', { text: row.title, day: longDay(i18n.language, day) }), `row-open-${row.key}`);
  const water = row.water && canEditLog(row.water) ? row.water : null;
  const other = !row.water && EDITABLE_TABLES.includes(row.table);
  const edit = water ? () => onEditWater(water) : other ? () => onEditRow(row) : undefined;
  return (
    <SwipeRow label={row.title} onEdit={edit} onDelete={onDelete}>
      {flash ? <Flash /> : null}
      {edit ? line(edit, t('history.editRowLabel', { title: row.title, time }), `row-edit-${row.key}`) : line()}
    </SwipeRow>
  );
}

/** The soft highlight behind a new line, fading out over the same 900 ms as its slide. */
function Flash() {
  const { colors } = useTheme();
  const o = useSharedValue(1);
  useEffect(() => { o.set(withTiming(0, { duration: FLASH_MS })); }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.waterSoft }, style]} />;
}

const styles = StyleSheet.create({
  // Daily Log Next's .hist-sub: 4 under the card's title and 8 above the first line (the card's gap is 12).
  subs: { gap: 4, marginTop: -8, marginBottom: -4 },
  // .hist-hint: 8 under the last line.
  hint: { marginTop: -4 },
});

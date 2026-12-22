// The to-do sheet, as Daily Log Next's (features/todos/TodoSheet.tsx): the add form at the top (the words with an accent
// + button, the When chips with "Every day", and an alert time with a clear X), then Overdue / Today / Tomorrow /
// This week / Later with their counts, then "Show done". Tap a to-do's words to open it: move chips and Delete. Swipe
// right opens it too, swipe left deletes (with Undo). A tick shows done at once and the lists move 620 ms later, with
// sparkles, and a cheer when the day's last one is done.
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { getDb, restoreEntry, setTodoDone, LIMITS, type Todo } from '../db';
import { BottomSheet, Button, Chip, IconButton, Icons, KitText, SwipeRow, Tappable, Tick, useToast } from '../components/kit';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { haptic } from '../lib/haptics';
import { dayKey } from '../lib/day';
import { formatTime } from '../lib/water';
import { fmtTime } from '../dln/todos/dates';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { CheerPill, SPARKLE_BIG, SPARKLE_SMALL, Sparkles } from './CheerPill';
import { TICK_HOLD_MS, WHENS, rowTags, sheetView, tickEffects, type SheetWhen } from './todayTodos';
import { addSheetTodo, deleteSheetTodo, ensureDailyTodos, listSheetTodos, moveSheetTodo } from './todoStore';

type Props = { visible: boolean; onClose: () => void; userId: string; todos?: readonly Todo[]; editId?: string | null };

// "Show done" is kept between openings, as Daily Log Next's module variable.
let showDoneKept = false;

export function TodosSheet(props: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title={t('todoSheet.title')} testID="home-todos-sheet" toasts>
      {/* Made fresh on each open, so the form and the open row start empty. */}
      {props.visible ? <Body {...props} /> : null}
    </BottomSheet>
  );
}

const EXPO_OUT = Easing.bezier(0.16, 1, 0.3, 1);

function timeDate(hhmm: string): Date {
  const d = new Date();
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

function Body({ userId, todos: given, editId }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const theme = useTheme();
  const { colors, radius } = theme;
  const win = useWindowDimensions();
  const [list, setList] = useState<Todo[]>(() => [...(given ?? [])]);
  const [text, setText] = useState('');
  const [when, setWhen] = useState<SheetWhen>('today');
  const [time, setTime] = useState('');
  const [picking, setPicking] = useState(false);
  const [focused, setFocused] = useState(false);
  const [openId, setOpenId] = useState<string | null>(editId ?? null);
  const [popId, setPopId] = useState<string | null>(null);
  // Opened from a swipe on a done row: show the done ones, so the row is there.
  const [showDone, setShowDoneState] = useState(() => showDoneKept || !!given?.find((x) => x.id === editId)?.done);
  const [flips, setFlips] = useState<Set<string>>(() => new Set());
  const [spark, setSpark] = useState<{ id: string; n: number } | null>(null);
  const [cheer, setCheer] = useState({ n: 0, top: 0 });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const root = useRef<ComponentRef<typeof View>>(null);
  const baseY = useRef<number | null>(null);
  const holding = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const today = dayKey(new Date());

  const setShowDone = (v: boolean) => { showDoneKept = v; setShowDoneState(v); };

  const load = useCallback(async () => {
    const db = await getDb();
    const now = new Date();
    await ensureDailyTodos(db, userId, dayKey(now), now).catch(() => false);
    const rows = await listSheetTodos(db, userId, now);
    if (!holding.current) setList(rows);
  }, [userId]);

  useEffect(() => {
    void Promise.resolve().then(load);
    // Changes from Home, the chat or a notification's Done show here too (not while a tick is settling).
    const off = onDayChanged(() => { if (!holding.current) void load(); });
    return () => { off(); clearTimeout(holdTimer.current); };
  }, [load]);

  const guard = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch {
      toast({ message: t('todoSheet.failed'), kind: 'warning' });
    }
  };

  /** How far the sheet has scrolled this body, so the cheer shows at the top of what is in view. */
  const viewTop = () => new Promise<number>((resolve) => {
    const node = root.current;
    if (!node || baseY.current === null) { resolve(0); return; }
    node.measureInWindow((_x, y) => resolve(Math.max(0, (baseY.current ?? y) - y)));
  });

  const add = () => guard(async () => {
    if (!text.trim()) { input.current?.focus(); haptic.warn(); return; }
    const db = await getDb();
    const r = await addSheetTodo(db, userId, { text, when, time: time || null });
    setText('');
    setTime('');
    haptic.success();
    if (r.todo) setPopId(r.todo.id);
    if (r.todo && r.when !== 'today') toast({ message: t(`todoSheet.addedFor.${r.when}`), kind: 'success' });
    emitDayChanged();
    await load();
    input.current?.focus();
  });

  const tick = (row: Todo) => guard(async () => {
    const fx = tickEffects(list, row.id, today);
    setPopId(null);
    // The row shows its new state at once; the lists are drawn again a moment later.
    setFlips((f) => { const n = new Set(f); if (n.has(row.id)) n.delete(row.id); else n.add(row.id); return n; });
    holding.current = true;
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      holding.current = false;
      setFlips(new Set());
      void load();
    }, TICK_HOLD_MS);
    const db = await getDb();
    await setTodoDone(db, userId, row.id, !row.done);
    emitDayChanged();
    if (fx.sparkle) setSpark({ id: row.id, n: Date.now() });
    if (fx.cheer) {
      haptic.success();
      const top = await viewTop();
      setCheer({ n: Date.now(), top: top + 8 });
    }
  });

  const move = (row: Todo, to: SheetWhen) => guard(async () => {
    setOpenId(null);
    setPopId(null);
    const note = await moveSheetTodo(await getDb(), userId, row, to);
    if (note) toast({ message: t(note === 'daily' ? 'todoSheet.nowDaily' : 'todoSheet.noRepeat'), kind: 'success' });
    emitDayChanged();
    await load();
  });

  const remove = (row: Todo) => guard(async () => {
    setOpenId(null);
    setPopId(null);
    const db = await getDb();
    const r = await deleteSheetTodo(db, userId, row);
    emitDayChanged();
    await load();
    toast({ message: t(r.daily ? 'todoSheet.deletedDaily' : 'todoSheet.deleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreEntry(db, userId, 'todos', row.id).then(() => { emitDayChanged(); return load(); }) });
  });

  const view = sheetView(list, today);
  const doneLabel = view.done.length ? t(showDone ? 'todoSheet.hideDone' : 'todoSheet.showDone', { count: view.done.length }) : null;
  const cardStyle = [styles.card, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card }, theme.shadow(1)];

  const row = (x: Todo, i: number) => (
    <TodoLine
      key={x.id}
      row={x}
      first={i === 0}
      today={today}
      open={openId === x.id}
      pop={popId === x.id}
      drawnDone={!!x.done !== flips.has(x.id)}
      spark={spark?.id === x.id ? spark.n : 0}
      onTick={() => void tick(x)}
      onOpen={() => { setPopId(null); setOpenId(openId === x.id ? null : x.id); }}
      onMove={(to) => void move(x, to)}
      onDelete={() => void remove(x)}
    />
  );
  const timeWords = time ? t('todoSheet.alertAt', { time: fmtTime(time) }) : t('todoSheet.addTime');

  return (
    <View ref={root} style={styles.body} onLayout={() => root.current?.measureInWindow((_x, y) => { if (baseY.current === null) baseY.current = y; })}>
      <View style={styles.form}>
        <View style={[styles.inputRow, { backgroundColor: colors.surface, borderColor: focused ? colors.accent : colors.line, borderRadius: radius.pill }]}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            placeholder={t('todoSheet.placeholder')}
            placeholderTextColor={colors.text3}
            maxLength={LIMITS.todo}
            accessibilityLabel={t('todoSheet.inputLabel')}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={() => void add()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[theme.text('body'), styles.field, { color: colors.text }]}
            testID="home-todo-input"
          />
          <IconButton icon={Icons.Plus} variant="accent" label={t('todoSheet.add')} onPress={() => void add()} testID="home-todo-add" />
        </View>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('todoSheet.when')}>
          {WHENS.map((w) => <Chip key={w} label={t(`todoSheet.whens.${w}`)} selected={when === w} onPress={() => { setPopId(null); setWhen(w); }} testID={`todo-when-${w}`} />)}
        </View>
        <View style={styles.timeRow}>
          <Tappable
            label={timeWords}
            hint={t('todoSheet.timeHint')}
            onPress={() => setPicking(true)}
            pressedStyle={{ backgroundColor: colors.surface2 }}
            style={[styles.timeChip, { borderRadius: radius.pill, borderColor: colors.line, borderStyle: time ? 'solid' : 'dashed', backgroundColor: time ? colors.accentSoft : 'transparent' }]}
            testID="todo-time"
          >
            <Icons.ClockIcon size={size.iconSm} color={colors.text} />
            <KitText size="label" role="bodySemi">{timeWords}</KitText>
          </Tappable>
          {time ? <IconButton icon={Icons.X} variant="plain" label={t('todoSheet.clearTime')} onPress={() => setTime('')} testID="todo-time-clear" /> : null}
        </View>
      </View>

      {view.empty ? <KitText tone="text2" align="center" style={styles.empty}>{t('todoSheet.empty')}</KitText> : null}
      {view.groups.map((g) => (
        <View key={g.key} testID={`todo-group-${g.key}`}>
          <View style={styles.head} accessible accessibilityRole="header" accessibilityLabel={t('todoSheet.groupCount', { group: t(`todoSheet.groups.${g.key}`), count: g.rows.length })}>
            <KitText size="label" role="bodyBold" tone={g.late ? 'bad' : 'text2'}>{t(`todoSheet.groups.${g.key}`)}</KitText>
            <View style={[styles.count, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
              <KitText size="label" role="bodySemi" tone={g.late ? 'bad' : 'text2'} tabular>{String(g.rows.length)}</KitText>
            </View>
          </View>
          <View style={cardStyle}>{g.rows.map(row)}</View>
        </View>
      ))}
      {doneLabel ? <Button full variant="ghost" label={doneLabel} onPress={() => { setPopId(null); setShowDone(!showDone); }} testID="todo-done-toggle" /> : null}
      {doneLabel && showDone ? <View testID="todo-group-done" style={cardStyle}>{view.done.map(row)}</View> : null}

      <CheerPill shownAt={cheer.n} top={cheer.top} text={t('todoSheet.cheer')} />
      {cheer.n ? (
        <View pointerEvents="none" style={[styles.point, { left: win.width / 2 - 16, top: cheer.top + win.height * 0.2 }]}>
          <Sparkles burst={cheer.n} n={SPARKLE_BIG.n} spread={SPARKLE_BIG.spread} />
        </View>
      ) : null}
      {picking ? (
        <DateTimePicker
          value={timeDate(time || '09:00')}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_, date) => { setPicking(false); if (date) setTime(formatTime(date)); }}
        />
      ) : null}
    </View>
  );
}

function TodoLine({ row, first, today, open, pop, drawnDone, spark, onTick, onOpen, onMove, onDelete }: {
  row: Todo; first: boolean; today: string; open: boolean; pop: boolean; drawnDone: boolean; spark: number;
  onTick: () => void; onOpen: () => void; onMove: (to: SheetWhen) => void; onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const tags = rowTags(row, today);
  // A new row comes in from 6 px above, a little small; a tick to done bumps the tick (Daily Log Next .pop, .td-check).
  const enter = useSharedValue(pop && animate ? 0 : 1);
  const bump = useSharedValue(1);
  useEffect(() => {
    if (pop && animate) enter.set(withTiming(1, { duration: 280, easing: EXPO_OUT }));
    else enter.set(1);
  }, [pop, animate, enter]);
  useEffect(() => {
    if (spark && animate) bump.set(withSequence(withTiming(1.18, { duration: 130, easing: motion.easeSpring }), withTiming(1, { duration: 130, easing: motion.easeSpring })));
  }, [spark, animate, bump]);
  const enterStyle = useAnimatedStyle(() => ({ opacity: enter.get(), transform: [{ translateY: -6 * (1 - enter.get()) }, { scale: 0.98 + 0.02 * enter.get() }] }));
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.get() }] }));
  const title = row.title;
  const words = [title, tags.overdue ? t('todoSheet.tag.overdue') : '', tags.daily ? t('todoSheet.tag.daily') : '', tags.time].filter(Boolean).join(', ');
  return (
    <Animated.View style={[first ? null : { borderTopWidth: 1, borderTopColor: colors.line }, spark ? styles.raised : null, enterStyle]} testID={`todo-row-${row.id}`}>
      <SwipeRow label={title} onEdit={onOpen} onDelete={onDelete}>
        <View style={styles.item}>
          <View>
            <Animated.View style={bumpStyle}>
              <Tick label={drawnDone ? t('home.markOpenHint', { title }) : t('home.markDoneHint', { title })} checked={drawnDone} onChange={onTick} testID={`todo-tick-${row.id}`} />
            </Animated.View>
            <View pointerEvents="none" style={styles.tickPoint}><Sparkles burst={spark} n={SPARKLE_SMALL.n} spread={SPARKLE_SMALL.spread} /></View>
          </View>
          <Tappable label={words} hint={t(open ? 'todoSheet.closeHint' : 'todoSheet.openHint')} state={{ expanded: open }} onPress={onOpen} pressScale={1} style={styles.textTap} testID={`todo-open-${row.id}`}>
            <KitText tone={drawnDone ? 'text3' : 'text'} style={drawnDone ? styles.struck : null}>{title}</KitText>
          </Tappable>
          {tags.overdue ? <Tag text={t('todoSheet.tag.overdue')} bg={colors.badSoft} tone="text" /> : null}
          {tags.daily ? <Tag text={t('todoSheet.tag.daily')} bg={colors.surface2} tone="text2" /> : null}
          {tags.time ? <Tag text={tags.time} bg={colors.surface2} tone="text2" /> : null}
        </View>
      </SwipeRow>
      {open ? (
        <View style={styles.edit} testID={`todo-panel-${row.id}`}>
          <View style={styles.chips}>
            {WHENS.map((w) => <Chip key={w} label={t(`todoSheet.whens.${w}`)} selected={tags.activeWhen === w} onPress={() => onMove(w)} testID={`todo-move-${row.id}-${w}`} />)}
          </View>
          <Button small variant="danger" icon={Icons.Trash} label={t('todoSheet.delete')} onPress={onDelete} testID={`todo-del-${row.id}`} />
        </View>
      ) : null}
    </Animated.View>
  );
}

function Tag({ text, bg, tone }: { text: string; bg: string; tone: 'text' | 'text2' }) {
  const { radius } = useTheme();
  return (
    <View style={[styles.tag, { backgroundColor: bg, borderRadius: radius.pill }]}>
      <KitText size="caption" role="bodySemi" tone={tone}>{text}</KitText>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  form: { gap: 12 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingRight: 4, paddingLeft: 16, borderWidth: 1 },
  field: { flex: 1, minHeight: size.tap, paddingVertical: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeChip: { minHeight: size.tap, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderWidth: 1 },
  empty: { paddingVertical: 24, paddingHorizontal: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 4, marginBottom: 8 },
  count: { paddingHorizontal: 8 },
  card: { borderWidth: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.tap, paddingVertical: 8, paddingHorizontal: 12 },
  textTap: { flex: 1, minHeight: size.tap, justifyContent: 'center' },
  struck: { textDecorationLine: 'line-through' },
  tag: { paddingHorizontal: 8, paddingVertical: 4 },
  edit: { gap: 8, alignItems: 'flex-start', paddingLeft: 12 + size.tap, paddingRight: 12, paddingBottom: 12 },
  raised: { zIndex: 10, elevation: 10 },
  tickPoint: { position: 'absolute', left: 14, top: 14, width: 0, height: 0 },
  point: { position: 'absolute', width: 0, height: 0 },
});

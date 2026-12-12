// The cards on the History screen, in Daily Log's look: the month calendar, search, best and worst day,
// streak and badges, this week's summary and the last 30 days.
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Card, Chip, Divider, IconButton, Icons, KitText, Tappable, TextField } from '../components/kit';
import type { Icon } from '../components/kit/icons';
import { useTheme, type Palette } from '../theme';
import { motion, useMotionEnabled } from '../theme/motion';
import { keyToDate, shiftKey } from '../logic/dates';
import { rangeKeys, searchEntries, type Badge, type BadgeId, type BestWorst, type RangeKind, type ScoredDay, type SearchEntry, type WeeklySummary } from '../logic/history';
import { ENTRY_CATS, type EntryCat, type LoggedRow } from '../home/LoggedCard';
import { monthGrid, type Month } from './calendar';

/** "Today", "Yesterday" or "Monday 9 March". */
export function dayName(t: TFunction, lang: string, key: string, today: string, short = false): string {
  if (key === today) return t('history.today');
  if (key === shiftKey(today, -1)) return t('history.yesterday');
  return keyToDate(key).toLocaleDateString(lang, short ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' });
}

function shortDate(lang: string, key: string): string {
  return keyToDate(key).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

const CAT_COLOR: Record<EntryCat, keyof Palette> = {
  water: 'catWater', food: 'catFood', meds: 'catMeds', move: 'catMove', note: 'catMood', sleep: 'catSleep', feel: 'catMood', todo: 'good',
};

function useEnter(delay = 0) {
  const moving = useMotionEnabled();
  return moving ? FadeInDown.duration(motion.slow).delay(delay) : FadeIn.duration(motion.base);
}

/* ---------- Calendar ---------- */

export type CalendarDay = { ml: number; entries: number; cats: EntryCat[] };

type CalendarProps = {
  month: Month;
  canPrev: boolean;
  onMonth: (step: -1 | 1) => void;
  info: (key: string) => CalendarDay | undefined;
  goal: number;
  today: string;
  selected: string;
  onSelect: (key: string) => void;
};

export function CalendarCard({ month, canPrev, onMonth, info, goal, today, selected, onSelect }: CalendarProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const moving = useMotionEnabled();
  const weeks = monthGrid(month);
  const title = new Date(month.year, month.month0, 1).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' });
  const canNext = `${month.year}-${String(month.month0 + 1).padStart(2, '0')}` < today.slice(0, 7);
  // 1 January 2024 was a Monday.
  const heads = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'narrow' }));
  return (
    <Card
      title={title}
      testID="history-calendar"
      right={
        <View style={styles.arrows}>
          <IconButton icon={Icons.CaretLeft} label={t('history.calendar.prev')} onPress={() => onMonth(-1)} disabled={!canPrev} testID="calendar-prev" />
          <IconButton icon={Icons.CaretRight} label={t('history.calendar.next')} onPress={() => onMonth(1)} disabled={!canNext} testID="calendar-next" />
        </View>
      }
    >
      <View style={styles.week} accessible={false}>
        {heads.map((h, i) => <KitText key={i} size="label" tone="text3" align="center" style={styles.cell}>{h}</KitText>)}
      </View>
      <Animated.View key={`${month.year}-${month.month0}`} entering={moving ? FadeIn.duration(motion.base) : undefined} style={styles.grid}>
        {weeks.map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((key, di) => {
              if (!key) return <View key={di} style={styles.cell} />;
              const d = info(key);
              const future = key > today;
              const met = !!d && goal > 0 && d.ml >= goal;
              const isSel = key === selected;
              const label = t('history.calendar.dayLabel', {
                day: keyToDate(key).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }),
                ml: d?.ml ?? 0,
                count: d?.entries ?? 0,
              }) + (met ? `. ${t('history.calendar.goalMet')}` : '');
              return (
                <View key={key} style={styles.cell}>
                  <Tappable
                    label={label}
                    onPress={() => onSelect(key)}
                    disabled={future}
                    hapticKind="tick"
                    state={{ selected: isSel }}
                    testID={`day-${key}`}
                    style={[
                      styles.day,
                      { borderRadius: radius.md, backgroundColor: isSel ? colors.accent : met ? colors.goodSoft : 'transparent', borderColor: key === today && !isSel ? colors.accent : 'transparent' },
                    ]}
                  >
                    <KitText size="label" role={key === today ? 'bodyBold' : 'body'} tone={isSel ? 'onAccent' : future ? 'text3' : 'text'} tabular>{Number(key.slice(8))}</KitText>
                    <View style={styles.dots}>
                      {(d?.cats ?? []).slice(0, 3).map((c) => <View key={c} style={[styles.dot, { backgroundColor: isSel ? colors.onAccent : colors[CAT_COLOR[c]] }]} />)}
                    </View>
                  </Tappable>
                </View>
              );
            })}
          </View>
        ))}
      </Animated.View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors.catFood }]} /><KitText size="label" tone="text2">{t('history.calendar.hasEntries')}</KitText></View>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: colors.goodSoft, borderRadius: radius.sm }]} /><KitText size="label" tone="text2">{t('history.calendar.goalMet')}</KitText></View>
      </View>
    </Card>
  );
}

/* ---------- Search ---------- */

const RANGES = ['any', 'week', 'month', 'last30'] as const;
type SearchRange = (typeof RANGES)[number];
const PAGE = 30;

export function SearchCard({ rowsByDay, today, onOpenDay }: { rowsByDay: Record<string, LoggedRow[]>; today: string; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<EntryCat | 'all'>('all');
  const [range, setRange] = useState<SearchRange>('any');
  const [shown, setShown] = useState(PAGE);
  const active = q.trim() !== '' || cat !== 'all' || range !== 'any';

  const index = useMemo(() => {
    const out: Record<string, SearchEntry[]> = {};
    for (const [k, rows] of Object.entries(rowsByDay)) {
      out[k] = rows.map((r) => ({ id: r.key, cat: r.cat, text: r.title, time: timeText(r.at), createdAt: Date.parse(r.at) }));
    }
    return out;
  }, [rowsByDay]);

  const hits = useMemo(() => {
    if (!active) return [];
    let from: string | undefined;
    let to: string | undefined;
    if (range === 'last30') { from = shiftKey(today, -29); to = today; }
    if (range === 'week' || range === 'month') { const keys = rangeKeys(range, today); from = keys[0]; to = keys[keys.length - 1]; }
    return searchEntries(index, { q, cat: cat === 'all' ? undefined : cat, from, to });
  }, [active, cat, index, q, range, today]);

  const reset = () => { setQ(''); setCat('all'); setRange('any'); setShown(PAGE); };
  const visible = hits.slice(0, shown);
  const groups: { key: string; items: typeof visible }[] = [];
  for (const h of visible) {
    const last = groups[groups.length - 1];
    if (last && last.key === h.key) last.items.push(h);
    else groups.push({ key: h.key, items: [h] });
  }

  return (
    <Card title={t('history.search.title')} testID="history-search">
      <TextField label={t('history.search.label')} value={q} onChangeText={(v) => { setQ(v); setShown(PAGE); }} placeholder={t('history.search.placeholder')} testID="search-text" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {(['all', ...ENTRY_CATS] as const).map((c) => (
          <Chip key={c} label={t(`history.cats.${c}`)} selected={cat === c} dot={c === 'all' ? undefined : CAT_COLOR[c]} onPress={() => { setCat(c); setShown(PAGE); }} testID={`search-cat-${c}`} />
        ))}
      </ScrollView>
      <View style={styles.wrapRow}>
        {RANGES.map((r) => <Chip key={r} label={t(`history.search.range.${r}`)} selected={range === r} onPress={() => { setRange(r); setShown(PAGE); }} testID={`search-range-${r}`} />)}
      </View>
      {active ? (
        <View style={styles.gap8} accessibilityLiveRegion="polite">
          <View style={styles.between}>
            <KitText size="label" tone="text2">{t('history.search.count', { count: hits.length })}</KitText>
            <Button small variant="ghost" label={t('history.search.clear')} onPress={reset} testID="search-clear" />
          </View>
          {groups.map((g) => (
            <View key={g.key} style={styles.gap8}>
              <KitText size="label" role="bodySemi" tone="text2">{dayName(t, i18n.language, g.key, today)}</KitText>
              {g.items.map(({ entry }) => (
                <Tappable key={entry.id} label={t('history.search.hitLabel', { text: entry.text, day: dayName(t, i18n.language, g.key, today) })} onPress={() => onOpenDay(g.key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.hit}>
                  <KitText size="label" tone="text2" tabular style={styles.time}>{entry.time ?? ''}</KitText>
                  <View style={[styles.dot, { backgroundColor: colors[CAT_COLOR[entry.cat as EntryCat] ?? 'accent'] }]} />
                  <KitText style={styles.grow}>{entry.text}</KitText>
                </Tappable>
              ))}
            </View>
          ))}
          {hits.length > shown ? <Button small variant="secondary" label={t('history.search.more')} onPress={() => setShown((n) => n + PAGE)} /> : null}
        </View>
      ) : (
        <KitText size="label" tone="text2">{t('history.search.hint')}</KitText>
      )}
    </Card>
  );
}

function timeText(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ---------- Best and worst day ---------- */

const BW: RangeKind[] = ['week', 'lastweek', 'month', 'lastmonth'];

export function BestWorstCard({ result, range, onRange, today, onOpenDay }: { result: BestWorst; range: RangeKind; onRange: (r: RangeKind) => void; today: string; onOpenDay: (key: string) => void }) {
  const { t } = useTranslation();
  return (
    <Card title={t('history.bestWorst.title')} testID="history-bestworst">
      <View style={styles.wrapRow}>
        {BW.map((r) => <Chip key={r} label={t(`history.bestWorst.range.${r}`)} selected={range === r} onPress={() => onRange(r)} testID={`bw-${r}`} />)}
      </View>
      {result.enough && result.best && result.worst ? (
        <View accessibilityLiveRegion="polite">
          <DayLine kind="best" day={result.best} today={today} onOpen={onOpenDay} />
          <Divider />
          <DayLine kind="worst" day={result.worst} today={today} onOpen={onOpenDay} />
        </View>
      ) : (
        <KitText tone="text2">{t('history.bestWorst.notEnough')}</KitText>
      )}
      <KitText size="label" tone="text3">{t('history.bestWorst.note')}</KitText>
    </Card>
  );
}

function DayLine({ kind, day, today, onOpen }: { kind: 'best' | 'worst'; day: ScoredDay; today: string; onOpen: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const name = dayName(t, i18n.language, day.key, today);
  const facts = t('history.bestWorst.facts', { ml: day.ml, count: day.entries, done: day.todosDone });
  return (
    <Tappable label={`${t(`history.bestWorst.${kind}`)}: ${name}. ${facts}`} onPress={() => onOpen(day.key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.line, { borderRadius: radius.md }]} testID={`bw-${kind}-day`}>
      <View style={[styles.badge, { backgroundColor: kind === 'best' ? colors.goodSoft : colors.surface2, borderRadius: radius.pill }]}>
        {kind === 'best' ? <Icons.Star color={colors.good} weight="fill" /> : <Icons.Drop color={colors.text2} />}
      </View>
      <View style={styles.grow}>
        <KitText size="label" tone="text2">{t(`history.bestWorst.${kind}`)}</KitText>
        <KitText role="bodySemi">{name}</KitText>
        <KitText size="label" tone="text2">{facts}</KitText>
      </View>
      <Icons.CaretRight color={colors.text3} />
    </Tappable>
  );
}

/* ---------- Streak and badges ---------- */

const BADGE_ICON: Record<BadgeId, Icon> = { first: Icons.Leaf, streak7: Icons.Flame, comeback: Icons.Sun };
const BADGES: BadgeId[] = ['first', 'streak7', 'comeback'];

export function StreakCard({ streak, badges }: { streak: { current: number; best: number }; badges: Badge[] }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Card title={t('history.badges.title')} testID="history-badges">
      <View style={styles.stats}>
        <Stat value={t('history.badges.days', { count: streak.current })} label={t('history.badges.current')} />
        <Stat value={t('history.badges.days', { count: streak.best })} label={t('history.badges.best')} />
      </View>
      {BADGES.map((id, i) => {
        const b = badges.find((x) => x.id === id);
        const Ic = BADGE_ICON[id];
        return (
          <View key={id}>
            {i ? <Divider /> : null}
            <View style={styles.line} accessible accessibilityLabel={`${t(`history.badges.${id}.name`)}. ${b ? t('history.badges.earned', { date: shortDate(i18n.language, b.at) }) : t(`history.badges.${id}.how`)}`}>
              <View style={[styles.badge, { backgroundColor: b ? colors.accentSoft : colors.surface2, borderRadius: radius.pill }]}>
                <Ic color={b ? colors.accent : colors.text3} weight={b ? 'fill' : 'regular'} />
              </View>
              <View style={styles.grow}>
                <KitText role="bodySemi" tone={b ? 'text' : 'text2'}>{t(`history.badges.${id}.name`)}</KitText>
                <KitText size="label" tone="text2">
                  {b ? t('history.badges.earned', { date: shortDate(i18n.language, b.at) }) + (b.count > 1 ? ` · ${t('history.badges.times', { count: b.count })}` : '') : t(`history.badges.${id}.how`)}
                </KitText>
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface2, borderRadius: radius.md }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <KitText size="subhead" role="bodyBold" tabular>{value}</KitText>
      <KitText size="label" tone="text2">{label}</KitText>
    </View>
  );
}

/* ---------- This week ---------- */

export function weekText(t: TFunction, lang: string, w: WeeklySummary, goal: number): string {
  const lines = [
    t('history.week.shareTitle', { from: shortDate(lang, w.keys[0]), to: shortDate(lang, w.keys[6]) }),
    t('history.week.shareAverage', { ml: w.averageMl, goal }),
    t('history.week.shareGoalDays', { count: w.goalDays }),
    t('history.week.shareLogged', { count: w.loggedDays }),
    t('history.week.shareTodos', { count: w.todosDone }),
  ];
  return lines.join('\n');
}

export function WeekCard({ week, goal, today, onShare, onHide, onOpenDay }: { week: WeeklySummary; goal: number; today: string; onShare: () => void; onHide: () => void; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const enter = useEnter();
  return (
    <Animated.View entering={enter}>
      <Card title={t('history.week.title')} testID="history-week" right={<KitText size="label" tone="text2">{t('history.week.range', { from: shortDate(i18n.language, week.keys[0]), to: shortDate(i18n.language, week.keys[6]) })}</KitText>}>
        <View style={styles.stats}>
          <Stat value={t('history.week.ml', { ml: week.averageMl })} label={t('history.week.average')} />
          <Stat value={t('history.week.ofSeven', { n: week.goalDays })} label={t('history.week.goalDays')} />
        </View>
        <View style={styles.stats}>
          <Stat value={t('history.week.ofSeven', { n: week.loggedDays })} label={t('history.week.logged')} />
          <Stat value={String(week.todosDone)} label={t('history.week.todos')} />
        </View>
        {week.best ? (
          <Button variant="ghost" small label={t('history.week.best', { day: dayName(t, i18n.language, week.best.key, today) })} onPress={() => week.best && onOpenDay(week.best.key)} testID="week-best" />
        ) : null}
        {week.badges.length ? <KitText size="label" tone="text2">{t('history.week.badges', { names: week.badges.map((b) => t(`history.badges.${b.id}.name`)).join(', ') })}</KitText> : null}
        <View style={styles.buttons}>
          <View style={styles.grow}><Button full variant="secondary" icon={Icons.ShareIcon} label={t('history.week.share')} onPress={onShare} testID="week-share" /></View>
          <View style={styles.grow}><Button full variant="ghost" label={t('history.week.hide')} onPress={onHide} testID="week-hide" /></View>
        </View>
        <KitText size="label" tone="text3">{t('history.week.goalNote', { goal })}</KitText>
      </Card>
    </Animated.View>
  );
}

/* ---------- Last 30 days ---------- */

export function AllDaysCard({ days, goal, today, onOpenDay }: { days: { key: string; ml: number; entries: number }[]; goal: number; today: string; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Card title={t('history.allDays.title')} testID="history-alldays">
      {days.map((d, i) => {
        const pct = goal > 0 ? Math.min(1, d.ml / goal) : 0;
        const name = dayName(t, i18n.language, d.key, today, true);
        const facts = t('history.allDays.facts', { ml: d.ml, count: d.entries });
        return (
          <View key={d.key}>
            {i ? <Divider /> : null}
            <Tappable label={`${name}. ${facts}`} onPress={() => onOpenDay(d.key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.dayRow, { borderRadius: radius.md }]} testID={`alldays-${d.key}`}>
              <View style={styles.dayRowHead}>
                <KitText role="bodySemi" style={styles.grow}>{name}</KitText>
                <KitText size="label" tone="text2" tabular>{facts}</KitText>
              </View>
              <View style={[styles.bar, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
                <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: pct >= 1 ? colors.good : colors.water, borderRadius: radius.pill }]} />
              </View>
            </Tappable>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  arrows: { flexDirection: 'row', gap: 8 },
  grid: { gap: 4 },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center' },
  day: { width: '100%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, gap: 4, paddingVertical: 4 },
  dots: { flexDirection: 'row', gap: 4, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  swatch: { width: 16, height: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { gap: 8, paddingVertical: 4 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gap8: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 4 },
  time: { width: 48 },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 4 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, padding: 12, gap: 4 },
  buttons: { flexDirection: 'row', gap: 12 },
  dayRow: { gap: 8, minHeight: 56, paddingVertical: 8, justifyContent: 'center' },
  dayRowHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
});

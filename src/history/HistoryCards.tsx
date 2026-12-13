// The cards on the History screen, matched to Daily Log Next: the month calendar, the picked day with
// "Open day", search, best and worst day, the weekly summary card and every day with entries.
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BottomSheet, Button, Card, Chip, IconButton, Icons, KitText, SearchField, Tappable } from '../components/kit';
import { useTheme, type Palette } from '../theme';
import { size } from '../theme/tokens';
import { motion, useMotionEnabled } from '../theme/motion';
import { dateToKey, keyToDate, shiftKey } from '../logic/dates';
import { searchEntries, type BestWorst, type RangeKind, type ScoredDay, type SearchEntry } from '../logic/history';
import { ENTRY_CATS, type EntryCat, type LoggedRow } from '../home/LoggedCard';
import { monthGrid, type Month } from './calendar';
import { dateYear, dayMonth, longDay, shortDayYear, weekdayLong } from './format';

/** "Today", "Yesterday" or "Monday 9 March" (used by screen readers and older callers). */
export function dayName(t: TFunction, lang: string, key: string, today: string, short = false): string {
  if (key === today) return t('history.today');
  if (key === shiftKey(today, -1)) return t('history.yesterday');
  return keyToDate(key).toLocaleDateString(lang, short ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' });
}

export const CAT_COLOR: Record<EntryCat, keyof Palette> = {
  water: 'catWater', food: 'catFood', meds: 'catMeds', move: 'catMove', note: 'catMood', sleep: 'catSleep', feel: 'catMood', todo: 'good',
};

export function timeText(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "07:50 • Water" over the entry's words. Daily Log Next's .hist-entry. */
export function EntryLine({ time, cat, text, onPress, label, testID }: { time: string; cat: EntryCat; text: string; onPress?: () => void; label?: string; testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const body = (
    <>
      <View style={styles.meta}>
        {time ? <KitText size="caption" tone="text2" tabular>{time}</KitText> : null}
        <View style={[styles.dot, { backgroundColor: colors[CAT_COLOR[cat]] }]} />
        <KitText size="caption" role="bodySemi">{t(`history.cats.${cat}`)}</KitText>
      </View>
      <KitText>{text}</KitText>
    </>
  );
  if (!onPress) return <View style={styles.entry} accessible accessibilityLabel={`${time} ${t(`history.cats.${cat}`)}: ${text}`}>{body}</View>;
  return (
    <Tappable label={label ?? text} onPress={onPress} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.entry} testID={testID}>
      {body}
    </Tappable>
  );
}

/** A thin line between list rows, with no space of its own: the rows' padding gives the gap, as in Daily Log Next's lists. */
function Rule() {
  const { colors } = useTheme();
  return <View accessible={false} style={{ height: size.line, backgroundColor: colors.line }} />;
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
  const heads = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'short' }));
  return (
    <Card testID="history-calendar">
      <View style={styles.monthHead}>
        <IconButton icon={Icons.CaretLeft} label={t('history.calendar.prev')} onPress={() => onMonth(-1)} disabled={!canPrev} variant="plain" testID="calendar-prev" />
        <KitText size="subhead" role="bodyBold" align="center" header style={styles.grow}>{title}</KitText>
        <IconButton icon={Icons.CaretRight} label={t('history.calendar.next')} onPress={() => onMonth(1)} disabled={!canNext} variant="plain" testID="calendar-next" />
      </View>
      <View style={styles.week} accessible={false}>
        {heads.map((h, i) => <KitText key={i} size="caption" tone="text2" align="center" style={styles.cell}>{h}</KitText>)}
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
                    style={[styles.day, { borderRadius: radius.md, backgroundColor: isSel ? colors.accent : met ? colors.accentSoft : 'transparent', borderColor: key === today && !isSel ? colors.accent : 'transparent' }]}
                  >
                    <KitText size="body" role={d ? 'bodySemi' : 'body'} tone={isSel ? 'onAccent' : d ? 'text' : 'text3'} tabular>{Number(key.slice(8))}</KitText>
                    <View style={styles.dots}>
                      {(d?.cats ?? []).slice(0, 3).map((c) => <View key={c} style={[styles.dotSm, { backgroundColor: isSel ? colors.onAccent : colors[CAT_COLOR[c]] }]} />)}
                    </View>
                  </Tappable>
                </View>
              );
            })}
          </View>
        ))}
      </Animated.View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.dotSm, { backgroundColor: colors.text3 }]} /><KitText size="caption" tone="text2">{t('history.calendar.hasEntries')}</KitText></View>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: colors.accentSoft }]} /><KitText size="caption" tone="text2">{t('history.calendar.goalMet')}</KitText></View>
      </View>
    </Card>
  );
}

/* ---------- The picked day ---------- */

export function DayPanel({ dayKey, rows, ml, viewOnly, onOpen }: { dayKey: string; rows: LoggedRow[]; ml: number; viewOnly: boolean; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const title = longDay(i18n.language, dayKey);
  // Oldest first, as Daily Log Next lists a day.
  const ordered = useMemo(() => [...rows].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()), [rows]);
  return (
    <Card testID="history-day">
      <View>
        <KitText size="title" role="bodyBold" header>{title}</KitText>
        <KitText size="label" tone="text2">{t('history.day.summary', { ml, count: rows.length })}</KitText>
      </View>
      {rows.length ? (
        <View>
          {ordered.map((r, i) => (
            <View key={r.key}>
              {i ? <Rule /> : null}
              <EntryLine time={timeText(r.at)} cat={r.cat} text={r.title} onPress={onOpen} label={t('history.day.rowLabel', { text: r.title, day: title })} testID={`day-row-${r.key}`} />
            </View>
          ))}
        </View>
      ) : (
        <KitText tone="text2">{t('history.day.empty')}</KitText>
      )}
      {viewOnly ? <KitText size="label" tone="text2">{t('history.day.viewOnly')}</KitText> : null}
      <Button full label={t('history.day.open')} onPress={onOpen} testID="history-open-day" />
    </Card>
  );
}

/* ---------- Search ---------- */

const PAGE = 30;
type Which = 'from' | 'to';

export function SearchCard({ rowsByDay, today, onOpenDay }: { rowsByDay: Record<string, LoggedRow[]>; today: string; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<EntryCat | 'all'>('all');
  const [catOpen, setCatOpen] = useState(false);
  const [dates, setDates] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const [picker, setPicker] = useState<Which | null>(null);
  const [shown, setShown] = useState(PAGE);
  const active = q.trim() !== '' || cat !== 'all' || !!dates.from || !!dates.to;

  const index = useMemo(() => {
    const out: Record<string, SearchEntry[]> = {};
    for (const [k, rows] of Object.entries(rowsByDay)) {
      out[k] = rows.map((r) => ({ id: r.key, cat: r.cat, text: r.title, time: timeText(r.at), createdAt: Date.parse(r.at) }));
    }
    return out;
  }, [rowsByDay]);

  const hits = useMemo(() => {
    if (!active) return [];
    return searchEntries(index, { q, cat: cat === 'all' ? undefined : cat, from: dates.from ?? undefined, to: dates.to ?? undefined });
  }, [active, cat, index, q, dates]);

  const reset = () => { setQ(''); setCat('all'); setDates({ from: null, to: null }); setShown(PAGE); };
  const visible = hits.slice(0, shown);
  const field = [styles.select, { backgroundColor: colors.surface2, borderRadius: radius.input }];
  const catName = t(cat === 'all' ? 'history.search.allCats' : `history.cats.${cat}`);

  return (
    <Card title={t('history.search.title')} testID="history-search">
      <SearchField label={t('history.search.label')} value={q} onChange={(v) => { setQ(v); setShown(PAGE); }} placeholder={t('history.search.placeholder')} clearLabel={t('history.search.clearText')} testID="search-text" />
      <Tappable label={`${t('history.search.category')}: ${catName}`} onPress={() => setCatOpen(true)} pressedStyle={{ backgroundColor: colors.surfacePress }} style={field} testID="search-cat">
        <KitText style={styles.grow}>{catName}</KitText>
        <Icons.CaretDown color={colors.text2} size={size.iconSm} />
      </Tappable>
      <View style={styles.dates}>
        {(['from', 'to'] as const).map((w) => {
          const v = dates[w];
          const shownDate = v ? dateYear(i18n.language, v) : t('history.search.anyDay');
          return (
            <View key={w} style={styles.dateCol}>
              <KitText size="label" tone="text2">{t(`history.search.${w}`)}</KitText>
              <Tappable label={`${t(`history.search.${w}`)}: ${shownDate}`} onPress={() => setPicker(w)} pressedStyle={{ backgroundColor: colors.surfacePress }} style={field} testID={`search-${w}`}>
                <KitText tone={v ? 'text' : 'text2'} style={styles.grow}>{shownDate}</KitText>
                <Icons.CalendarIcon color={colors.text2} size={size.iconSm} />
              </Tappable>
            </View>
          );
        })}
      </View>
      {active ? (
        <View accessibilityLiveRegion="polite">
          <KitText size="label" tone="text2">{t('history.search.count', { count: hits.length })}</KitText>
          {visible.map(({ key, entry }, i) => (
            <View key={`${key}-${entry.id}`}>
              {i ? <Rule /> : null}
              <Tappable label={t('history.search.hitLabel', { text: entry.text, day: longDay(i18n.language, key) })} onPress={() => onOpenDay(key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.entry} testID={`hit-${entry.id}`}>
                <View style={styles.meta}>
                  <KitText size="caption" tone="text2" tabular>{shortDayYear(i18n.language, key)}</KitText>
                  <KitText size="caption" tone="text2" tabular>{entry.time ?? ''}</KitText>
                  <View style={[styles.dot, { backgroundColor: colors[CAT_COLOR[entry.cat as EntryCat] ?? 'accent'] }]} />
                  <KitText size="caption" role="bodySemi">{t(`history.cats.${entry.cat}`)}</KitText>
                </View>
                <KitText>{entry.text}</KitText>
              </Tappable>
            </View>
          ))}
          <View style={styles.actions}>
            {hits.length > shown ? <Button small variant="secondary" label={t('history.search.more')} onPress={() => setShown((n) => n + PAGE)} /> : null}
            <Button small variant="ghost" label={t('history.search.clear')} onPress={reset} testID="search-clear" />
          </View>
        </View>
      ) : (
        <KitText size="label" tone="text2">{t('history.search.hint')}</KitText>
      )}

      <BottomSheet visible={catOpen} onClose={() => setCatOpen(false)} title={t('history.search.category')} testID="search-cat-sheet">
        <View style={styles.wrapRow}>
          {(['all', ...ENTRY_CATS] as const).map((c) => (
            <Chip key={c} label={t(c === 'all' ? 'history.search.allCats' : `history.cats.${c}`)} selected={cat === c} dot={c === 'all' ? undefined : CAT_COLOR[c]} onPress={() => { setCat(c); setShown(PAGE); setCatOpen(false); }} testID={`search-cat-${c}`} />
          ))}
        </View>
      </BottomSheet>
      {picker ? (
        <DateTimePicker
          value={keyToDate(dates[picker] ?? today)}
          mode="date"
          maximumDate={keyToDate(today)}
          onChange={(_, date) => {
            const w = picker;
            setPicker(null);
            if (!date) return;
            setDates((d) => ({ ...d, [w]: dateToKey(date) }));
            setShown(PAGE);
          }}
        />
      ) : null}
    </Card>
  );
}

/* ---------- Best and worst day ---------- */

const BW: RangeKind[] = ['week', 'lastweek', 'month', 'lastmonth'];

export function BestWorstCard({ result, range, onRange, onOpenDay }: { result: BestWorst; range: RangeKind; onRange: (r: RangeKind) => void; onOpenDay: (key: string) => void }) {
  const { t } = useTranslation();
  return (
    <Card title={t('history.bestWorst.title')} testID="history-bestworst">
      <View style={styles.wrapRow}>
        {BW.map((r) => <Chip key={r} label={t(`history.bestWorst.range.${r}`)} selected={range === r} onPress={() => onRange(r)} testID={`bw-${r}`} />)}
      </View>
      {result.enough && result.best && result.worst ? (
        <View accessibilityLiveRegion="polite">
          <DayLine kind="best" day={result.best} onOpen={onOpenDay} />
          <Rule />
          <DayLine kind="worst" day={result.worst} onOpen={onOpenDay} />
        </View>
      ) : (
        <KitText tone="text2">{t('history.bestWorst.notEnough')}</KitText>
      )}
      <KitText size="label" tone="text2">{t('history.bestWorst.note')}</KitText>
    </Card>
  );
}

function DayLine({ kind, day, onOpen }: { kind: 'best' | 'worst'; day: ScoredDay; onOpen: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const name = dayMonth(i18n.language, day.key);
  const facts = t('history.bestWorst.facts', { ml: day.ml, met: day.met ? t('history.bestWorst.met') : '', count: day.entries, done: day.todosDone });
  const best = kind === 'best';
  return (
    <Tappable label={`${t(`history.bestWorst.${kind}`)}: ${name}. ${facts}. ${t('history.bestWorst.score', { score: day.score })}`} onPress={() => onOpen(day.key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.line} testID={`bw-${kind}-day`}>
      <KitText size="caption" role="bodySemi" tone={best ? 'good' : 'warn'} style={styles.bwLabel}>{t(`history.bestWorst.${kind}`)}</KitText>
      <View style={styles.grow}>
        <KitText role="bodyBold">{name}</KitText>
        <KitText size="caption" tone="text2">{facts}</KitText>
      </View>
      <View style={[styles.score, { backgroundColor: best ? colors.goodSoft : colors.warnSoft, borderRadius: radius.pill }]}>
        <KitText role="bodyBold" tabular>{day.score}</KitText>
      </View>
    </Tappable>
  );
}

/* ---------- Weekly summary card ---------- */

export function WeeklyCard({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <Card title={t('history.weekly.title')} testID="history-weekly">
      <KitText tone="text2">{t('history.weekly.text')}</KitText>
      <Button full variant="secondary" label={t('history.weekly.see')} onPress={onOpen} testID="history-see-week" />
    </Card>
  );
}

/* ---------- Every day with entries ---------- */

export function AllDaysCard({ days, goal, today, onOpenDay }: { days: { key: string; ml: number; entries: number }[]; goal: number; today: string; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const [shown, setShown] = useState(PAGE);
  return (
    <Card title={t('history.allDays.title')} testID="history-alldays">
      {days.length ? null : <KitText tone="text2">{t('history.allDays.empty')}</KitText>}
      {days.slice(0, shown).map((d, i) => {
        const pct = goal > 0 ? Math.min(1, d.ml / goal) : 0;
        const name = weekdayLong(i18n.language, d.key) + (d.key === today ? t('history.allDays.today') : '');
        const date = dateYear(i18n.language, d.key);
        const entries = t('history.allDays.entries', { count: d.entries });
        return (
          <View key={d.key}>
            {i ? <Rule /> : null}
            <Tappable label={`${name}, ${date}. ${d.ml} ml, ${entries}`} onPress={() => onOpenDay(d.key)} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.dayRow} testID={`alldays-${d.key}`}>
              <View style={styles.grow}>
                <KitText role="bodySemi">{name}</KitText>
                <KitText size="caption" tone="text2">{date}</KitText>
              </View>
              <View style={styles.dayRight}>
                <KitText role="bodyBold" tabular>{t('history.allDays.ml', { ml: d.ml })}</KitText>
                <View style={[styles.bar, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
                  <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: colors.water, borderRadius: radius.pill }]} />
                </View>
                <KitText size="caption" tone="text2">{entries}</KitText>
              </View>
            </Tappable>
          </View>
        );
      })}
      {days.length > shown ? <Button small variant="secondary" label={t('history.allDays.more')} onPress={() => setShown((n) => n + PAGE)} testID="alldays-more" /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  monthHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: { gap: 4 },
  week: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, alignItems: 'center' },
  day: { width: '100%', minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4, borderWidth: size.line },
  dots: { flexDirection: 'row', gap: 4, height: 4 },
  dotSm: { width: 4, height: 4, borderRadius: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  entry: { gap: 4, minHeight: 44, paddingVertical: 12, justifyContent: 'center' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16 },
  dates: { flexDirection: 'row', gap: 12 },
  dateCol: { flex: 1, gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12 },
  bwLabel: { width: 48 },
  score: { minWidth: 44, height: 32, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12 },
  dayRight: { alignItems: 'flex-end', gap: 4 },
  bar: { width: 48, height: 4, overflow: 'hidden' },
  fill: { height: 4 },
});

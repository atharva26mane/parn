// Weekly summary sheet: this week or last week, four numbers, the best day, badges and "Copy summary".
// Daily Log Next's weekly summary modal (History > See my week).
import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BottomSheet, Button, Icons, KitText, SegmentedControl, useToast } from '../components/kit';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/copy';
import { weeklySummary, type Badge, type DayStats, type WeeklySummary } from '../logic/history';
import { shortDay } from './format';

/** The copied text: the numbers in plain lines, then a line asking an AI chat to read the week. */
export function weekCopy(t: TFunction, lang: string, w: WeeklySummary, goal: number): string {
  const lines = [
    t('history.weekly.copyTitle', { from: shortDay(lang, w.keys[0]), to: shortDay(lang, w.keys[6]) }),
    t('history.weekly.copyAverage', { ml: w.averageMl, goal }),
    t('history.weekly.copyGoalDays', { n: w.goalDays }),
    t('history.weekly.copyLogged', { n: w.loggedDays }),
    t('history.weekly.copyTodos', { count: w.todosDone }),
    `${t('history.weekly.best')} ${w.best ? t('history.weekly.bestValue', { day: shortDay(lang, w.best.key), ml: w.best.ml }) : t('history.weekly.noBest')}`,
    `${t('history.weekly.badges')} ${w.badges.length ? w.badges.map((b) => t(`history.badges.${b.id}.name`)).join(', ') : t('history.weekly.none')}`,
    '',
    t('history.weekly.copyAsk'),
  ];
  return lines.join('\n');
}

type Props = { visible: boolean; onClose: () => void; stats: DayStats[]; goal: number; today: string; firstLog: string | null; badges: Badge[] };

export function WeekSheet({ visible, onClose, stats, goal, today, firstLog, badges }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [off, setOff] = useState<'0' | '-1'>('0');
  const w = useMemo(() => weeklySummary(stats, goal, today, firstLog, badges, Number(off)), [stats, goal, today, firstLog, badges, off]);
  const lang = i18n.language;
  const tiles = [
    { value: String(w.averageMl), label: t('history.weekly.mlDay') },
    { value: `${w.goalDays}/7`, label: t('history.weekly.goalDays') },
    { value: `${w.loggedDays}/7`, label: t('history.weekly.logged') },
    { value: String(w.todosDone), label: t('history.weekly.todos') },
  ];

  const copy = async () => {
    const ok = await copyText(weekCopy(t, lang, w, goal));
    if (ok) haptic.success();
    else haptic.warn();
    toast({ message: t(ok ? 'history.weekly.copied' : 'history.weekly.copyFail'), kind: ok ? 'success' : 'warning' });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('history.weekly.title')} testID="week-sheet">
      <SegmentedControl label={t('history.weekly.which')} value={off} onChange={setOff} options={[{ value: '0', label: t('history.weekly.this') }, { value: '-1', label: t('history.weekly.last') }]} testID="week-which" />
      <View style={styles.head}>
        <KitText size="subhead" role="bodyBold" header>{t('history.weekly.your')}</KitText>
        <KitText size="label" tone="text2">{t('history.weekly.range', { from: shortDay(lang, w.keys[0]), to: shortDay(lang, w.keys[6]) })}</KitText>
      </View>
      <StatGrid tiles={tiles} />
      <KitText>
        <KitText role="bodyBold">{t('history.weekly.best')} </KitText>
        {w.best ? t('history.weekly.bestValue', { day: shortDay(lang, w.best.key), ml: w.best.ml }) : t('history.weekly.noBest')}
      </KitText>
      <KitText>
        <KitText role="bodyBold">{t('history.weekly.badges')} </KitText>
        {w.badges.length ? w.badges.map((b) => t(`history.badges.${b.id}.name`)).join(', ') : t('history.weekly.none')}
      </KitText>
      <Button full icon={Icons.CopyIcon} label={t('history.weekly.copy')} onPress={() => void copy()} testID="week-copy" />
    </BottomSheet>
  );
}

/**
 * Plain figures in two columns with a thin line under each (Daily Log Next's .wks-grid and Insights' .ix-stats):
 * the number big and heavy, its label 4 under it. `noLastLine` leaves the bottom row without its line (.ix-stats).
 */
export function StatGrid({ tiles, noLastLine, extra }: { tiles: { value: string; label: string; a11y?: string }[]; noLastLine?: boolean; extra?: (i: number) => ReactNode }) {
  const { colors } = useTheme();
  const rows: (typeof tiles)[] = [];
  for (let r = 0; r < tiles.length; r += 2) rows.push(tiles.slice(r, r + 2));
  return (
    <View style={styles.grid}>
      {rows.map((row, ri) => (
        <View key={ri} style={styles.row}>
          {row.map((tile, ci) => (
            <View key={tile.label} style={[styles.stat, { borderBottomColor: colors.line }, noLastLine && ri === rows.length - 1 ? styles.noLine : null]} accessible accessibilityLabel={tile.a11y ?? `${tile.value} ${tile.label}`}>
              <KitText size="heading" role="display" tabular>{tile.value}</KitText>
              <KitText size="label" tone="text2">{tile.label}</KitText>
              {extra?.(ri * 2 + ci)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The sheet's 16 gap plus this: Daily Log Next's .wks-head sits 16 under the switch and 8 over the figures.
  head: { marginBottom: -8 },
  grid: { marginBottom: -4 },
  row: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, gap: 4, paddingVertical: 12, borderBottomWidth: size.line },
  noLine: { borderBottomWidth: 0 },
});

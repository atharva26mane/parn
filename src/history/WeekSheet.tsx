// Weekly summary sheet: this week or last week, four numbers, the best day, badges and "Copy summary".
// Daily Log Next's weekly summary modal (History > See my week).
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BottomSheet, Button, Divider, Icons, KitText, SegmentedControl, useToast } from '../components/kit';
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
      <View>
        <KitText size="subhead" role="bodyBold" header>{t('history.weekly.your')}</KitText>
        <KitText size="label" tone="text2">{t('history.weekly.range', { from: shortDay(lang, w.keys[0]), to: shortDay(lang, w.keys[6]) })}</KitText>
      </View>
      {[0, 2].map((row) => (
        <View key={row} style={styles.row}>
          {tiles.slice(row, row + 2).map((tile) => (
            <View key={tile.label} style={styles.stat} accessible accessibilityLabel={`${tile.value} ${tile.label}`}>
              <KitText size="heading" role="displayBold" tabular>{tile.value}</KitText>
              <KitText size="label" tone="text2">{tile.label}</KitText>
              <Divider />
            </View>
          ))}
        </View>
      ))}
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, gap: 4 },
});

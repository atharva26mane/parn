// Home cards for medicines and habits, as in Daily Log Next (HomeTrack): today's habits with a tick and streak, and
// today's medicine doses with a tick and a "running low" line. Each card shows only when it has something in it.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Glyph, Icons, KitText, Tappable, Tick, useToast } from '../components/kit';
import { getDb } from '../db';
import { toggleDose, toggleHabit } from '../db/track';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { habitsOn, habitStreak } from '../dln/track/habits';
import { dosesOn, isLow, lowMeds, type Dose } from '../dln/track/meds';
import { emitRemindersChanged } from '../reminders/events';
import { Streak } from './Streak';
import { clock } from './text';
import { tickKey, type TrackData } from './useTrack';

type Props = { userId: string; today: string; data: TrackData; changed: () => void; onOpenHabits: () => void; onOpenMeds: () => void };

/** The "2 of 3 >" button at the top right of a card. */
function More({ text, label, onPress, testID }: { text: string; label: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Tappable label={label} onPress={onPress} pressedStyle={{ opacity: 0.7 }} style={styles.more} testID={testID}>
      <KitText size="label" role="bodySemi" tone="accent" tabular>{text}</KitText>
      <Icons.CaretRight size={size.iconSm} color={colors.accent} />
    </Tappable>
  );
}

export function HabitsCard({ userId, today, data, changed, onOpenHabits }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const toast = useToast();
  const done = new Set(data.habits.filter((h) => data.ticks.has(tickKey(h.id, today))).map((h) => h.id));
  const list = habitsOn(data.habits, done, today);
  if (!list.length) return null;
  const count = list.filter((x) => x.done).length;
  const tick = async (id: string) => {
    try {
      await toggleHabit(await getDb(), userId, id, today);
      changed();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  return (
    <Card title={t('track.habits.title')} right={<More text={t('track.count', { done: count, total: list.length })} label={t('track.habits.open')} onPress={onOpenHabits} testID="home-habits-more" />} style={styles.card} testID="home-habits">
      {list.map(({ h, done: on }) => {
        const st = habitStreak(h, (k) => data.ticks.has(tickKey(h.id, k)), today);
        return (
          <View key={h.id} style={styles.row} testID={`home-habit-${h.id}`}>
            <Tick label={on ? t('track.habits.notDone', { name: h.name }) : t('track.habits.done', { name: h.name })} checked={on} onChange={() => void tick(h.id)} testID={`home-habit-tick-${h.id}`} />
            <Glyph name={h.icon} size={size.iconMd} color={on ? colors.text3 : colors.text2} />
            <View style={styles.grow}><KitText role="bodySemi" tone={on ? 'text3' : 'text'}>{h.name}</KitText></View>
            <Streak n={st.n} frozen={st.frozen.length} />
          </View>
        );
      })}
    </Card>
  );
}

export function MedsCard({ userId, today, data, changed, onOpenMeds }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const toast = useToast();
  const doses = dosesOn(data.meds, data.taken, today);
  const low = lowMeds(data.meds);
  if (!doses.length && !low.length) return null;
  const count = doses.filter((d) => d.taken).length;
  const tick = async (d: Dose) => {
    try {
      const r = await toggleDose(await getDb(), userId, d.med.id, d.time);
      changed();
      emitRemindersChanged();
      if (r.taken && isLow({ stock: r.stock, low: d.med.low })) toast({ message: t('track.meds.lowToast', { name: d.med.name, count: r.stock ?? 0 }), kind: 'warning' });
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  return (
    <Card title={t('track.meds.title')} right={<More text={doses.length ? t('track.count', { done: count, total: doses.length }) : t('track.meds.openShort')} label={t('track.meds.open')} onPress={onOpenMeds} testID="home-meds-more" />} style={styles.card} testID="home-meds">
      {doses.map((d) => (
        <View key={d.key} style={styles.row} testID={`home-dose-${d.key}`}>
          <Tick label={t(d.taken ? 'track.meds.notTaken' : 'track.meds.taken', { name: d.med.name, time: clock(d.time) })} checked={d.taken} onChange={() => void tick(d)} testID={`home-dose-tick-${d.key}`} />
          <View style={styles.grow}>
            <KitText role="bodySemi" tone={d.taken ? 'text3' : 'text'}>{d.med.name}</KitText>
            {d.med.dose ? <KitText size="caption" tone="text3">{d.med.dose}</KitText> : null}
          </View>
          <KitText size="label" tone="text3" tabular>{clock(d.time)}</KitText>
        </View>
      ))}
      {low.length ? (
        <View style={styles.low} testID="home-meds-low">
          <Icons.Warning size={size.iconSm} color={colors.warn} />
          <View style={styles.grow}>
            <KitText size="label" tone="text2">{t('track.meds.lowLine', { list: low.map((m) => t('track.meds.lowItem', { name: m.name, count: m.stock ?? 0 })).join(', ') })}</KitText>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.tap },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: size.tap, paddingLeft: 8 },
  low: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  grow: { flex: 1 },
});

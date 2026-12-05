import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayTotalsBetween, getDailyGoal, getDb, getSetting, setSetting } from '../db';
import { Button } from '../components/ui/Button';
import { dayKey } from '../lib/day';
import { summarizeWeek, weekKeys, weeklyStoryDue, type WeekSummary } from '../lib/week';
import { useTheme } from '../theme';

const shownKey = (userId: string) => `weekly.shown:${userId}`;

/** Sunday-evening story: one big number per card, Next to move on, Skip any time. Shown once per week. */
export function WeeklyStoryScreen({ userId, blocked }: { userId: string; blocked: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const [week, setWeek] = useState<WeekSummary | null>(null);
  const [card, setCard] = useState(0);

  useEffect(() => {
    if (blocked) return;
    let active = true;
    const check = async () => {
      try {
        const db = await getDb();
        const now = new Date();
        const today = dayKey(now);
        if (!weeklyStoryDue(now, await getSetting(db, shownKey(userId)), today)) return;
        const keys = weekKeys(today);
        const summary = summarizeWeek(keys, await dayTotalsBetween(db, userId, keys[0], keys[6]), await getDailyGoal(db, userId), today);
        await setSetting(db, shownKey(userId), today);
        if (active) { setCard(0); setWeek(summary); }
      } catch {
        // never block the app
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => { active = false; sub.remove(); };
  }, [userId, blocked]);

  if (!week) return null;
  const dayName = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { weekday: 'long' }); };
  const cards = week.totalMl === 0
    ? [{ small: t('weekly.title'), big: '', note: t('weekly.none') }]
    : [
        { small: t('weekly.goal'), big: t('weekly.goalBig', { met: week.met, days: week.days }), note: '' },
        { small: t('weekly.avg'), big: t('weekly.avgBig', { ml: week.averageMl }), note: '' },
        ...(week.best ? [{ small: t('weekly.best'), big: t('weekly.bestBig', { day: dayName(week.best.day) }), note: t('weekly.bestSmall', { ml: week.best.ml }) }] : []),
      ];
  const c = cards[card];
  const last = card === cards.length - 1;
  const close = () => setWeek(null);

  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View style={[styles.root, { backgroundColor: colors.primary, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {cards.map((_, i) => <View key={i} style={[styles.bar, { backgroundColor: colors.onPrimary, opacity: i <= card ? 1 : 0.35 }]} />)}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('weekly.skip')} onPress={close} style={styles.skip}><Text style={{ color: colors.onPrimary, fontSize: font('body'), fontWeight: '600' }}>{t('weekly.skip')}</Text></Pressable>
        <View accessible accessibilityLabel={`${t('weekly.card', { n: card + 1, total: cards.length })}. ${c.small}. ${c.big}. ${c.note}`} style={styles.center}>
          <Text style={{ color: colors.onPrimary, fontSize: font('title'), opacity: 0.9, textAlign: 'center' }}>{c.small}</Text>
          {c.big ? <Text style={{ color: colors.onPrimary, fontSize: 48, fontWeight: '800', textAlign: 'center' }}>{c.big}</Text> : null}
          {c.note ? <Text style={{ color: colors.onPrimary, fontSize: font('title'), textAlign: 'center' }}>{c.note}</Text> : null}
        </View>
        <Button variant="dark" label={last ? t('weekly.done') : t('weekly.next')} onPress={() => (last ? close() : setCard((n) => n + 1))} />
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: 24 }, bars: { flexDirection: 'row', gap: 6 }, bar: { flex: 1, height: 4, borderRadius: 2 }, skip: { alignSelf: 'flex-end', minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }, center: { flex: 1, justifyContent: 'center', gap: 12 } });

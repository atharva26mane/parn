import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayTotalsBetween, getDailyGoal, getDb } from '../db';
import { DayDetailSheet } from '../components/DayDetailSheet';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML, shiftKey } from '../lib/water';

const HISTORY_DAYS = 30;

type DayRow = { key: string; total: number };

/** Last 30 days, newest first. Days are read-only once their logs are older than 30 days. */
export function HistoryScreen({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [rows, setRows] = useState<DayRow[]>([]);
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = await getDb();
    const keys = Array.from({ length: HISTORY_DAYS }, (_, i) => shiftKey(todayKey, -i));
    const totals = await dayTotalsBetween(db, userId, keys[HISTORY_DAYS - 1], keys[0]);
    setRows(keys.map((key) => ({ key, total: totals[key] ?? 0 })));
    setGoal(await getDailyGoal(db, userId));
  }, [userId, todayKey]);

  useEffect(() => onWaterChanged(() => void load()), [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function dayLabel(key: string, index: number): string {
    if (index === 0) return t('history.today');
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{t('history.title')}</Text>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('history.subtitle')}</Text>
      <ScrollView contentContainerStyle={styles.list}>
        {rows.map((row, index) => {
          const reached = row.total >= goal;
          const status = row.total === 0 ? t('history.noLogs') : reached ? t('water.goalReached') : t('history.goalNotReached');
          return (
            <Pressable
              key={row.key}
              onPress={() => setSelected(row.key)}
              accessibilityRole="button"
              accessibilityLabel={t('history.dayRowLabel', { day: dayLabel(row.key, index), total: row.total, goal, status })}
              style={[styles.row, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.sm }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{dayLabel(row.key, index)}</Text>
                <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{status}</Text>
              </View>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.goal', { total: row.total, goal })}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <DayDetailSheet
        dayKey={selected}
        userId={userId}
        goal={goal}
        total={rows.find((r) => r.key === selected)?.total ?? 0}
        onClose={() => setSelected(null)}
        onChanged={() => void load()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, gap: 8 },
  list: { gap: 8, paddingBottom: 24 },
  row: { minHeight: 56, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
});

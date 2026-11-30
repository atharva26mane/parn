import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canEdit, getCheckIn, getDb, listLogsForDay, type CheckIn, type WaterLog } from '../db';
import { summaryLine } from '../checkin/summaryText';
import { useTheme } from '../theme';
import { onWaterChanged } from '../lib/waterEvents';
import { LogRow } from './LogRow';
import { EditLogSheet } from './EditLogSheet';

type Props = { dayKey: string | null; userId: string; goal: number; total: number; onClose: () => void; onChanged: () => void };

/** One day's logs. Tap a log to edit it (only if it is within the 30-day window). */
export function DayDetailSheet({ dayKey, userId, goal, total, onClose, onChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [localTotal, setLocalTotal] = useState(total);
  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);

  const load = useCallback(async () => {
    if (!dayKey) return;
    const db = await getDb();
    const rows = await listLogsForDay(db, userId, dayKey);
    setLogs([...rows].reverse());
    setLocalTotal(rows.reduce((sum, r) => sum + r.amount_ml, 0));
    setCheckIn(await getCheckIn(db, userId, dayKey));
  }, [dayKey, userId]);

  useEffect(() => {
    void Promise.resolve().then(load);
    return onWaterChanged(() => void load());
  }, [load]);

  if (!dayKey) return null;
  const reached = localTotal >= goal;
  const checkInText = summaryLine(t, checkIn);

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.close')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
            {t('history.dayTitle', { day: dayKey })}
          </Text>
          <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.goal', { total: localTotal, goal })}</Text>
          <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{reached ? t('water.goalReached') : t('history.goalNotReached')}</Text>
          {checkInText ? <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{checkInText}</Text> : null}
          {logs.length === 0 ? (
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('history.noLogs')}</Text>
          ) : (
            logs.map((log) => (
              <LogRow key={log.id} log={log} editable={canEdit(log)} onPress={setEditing} />
            ))
          )}
          <Pressable onPress={onClose} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.close')}</Text>
          </Pressable>
        </ScrollView>
      </View>
      <EditLogSheet
        log={editing}
        userId={userId}
        onClose={() => setEditing(null)}
        onChanged={() => {
          void load();
          onChanged();
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: { maxHeight: '90%' },
  content: { gap: 12, padding: 24 },
  button: { minHeight: 48, borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});

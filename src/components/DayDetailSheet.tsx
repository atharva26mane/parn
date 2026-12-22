import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { canEdit, getCheckIn, getDb, listLogsForDay, type CheckIn, type WaterLog } from '../db';
import { summaryLine } from '../checkin/summaryText';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { onWaterChanged } from '../lib/waterEvents';
import { longDay } from '../history/format';
import { BottomSheet, KitText } from './kit';
import { LogRow } from './LogRow';
import { EditLogSheet } from './EditLogSheet';

type Props = { dayKey: string | null; userId: string; goal: number; total: number; onClose: () => void; onChanged: () => void };

/**
 * One day's water logs, on the kit sheet (page colour, radius 28, grab handle, the theme's scrim) like Daily Log Next's
 * sheets. Tap a log to edit it (only if it is within the 30-day window).
 */
export function DayDetailSheet({ dayKey, userId, goal, total, onClose, onChanged }: Props) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [localTotal, setLocalTotal] = useState(total);
  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);
  // Keep the last day on screen while the sheet slides away.
  const [shown, setShown] = useState(dayKey);
  if (dayKey && dayKey !== shown) setShown(dayKey);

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

  const reached = localTotal >= goal;
  const checkInText = summaryLine(t, checkIn);

  return (
    <>
      <BottomSheet visible={!!dayKey} onClose={onClose} title={shown ? longDay(i18n.language, shown) : undefined} testID="day-detail-sheet">
        <View style={styles.body}>
          <KitText role="bodySemi" tabular>{t('water.goal', { total: localTotal, goal })}</KitText>
          <KitText size="label" tone="text2">{reached ? t('water.goalReached') : t('history.goalNotReached')}</KitText>
          {checkInText ? <KitText>{checkInText}</KitText> : null}
          {logs.length === 0 ? (
            <KitText tone="text2">{t('history.noLogs')}</KitText>
          ) : (
            <View>
              {logs.map((log, i) => (
                <View key={log.id}>
                  {i ? <View accessible={false} style={{ height: size.line, backgroundColor: colors.line }} /> : null}
                  <LogRow log={log} editable={canEdit(log)} onPress={setEditing} />
                </View>
              ))}
            </View>
          )}
        </View>
      </BottomSheet>
      <EditLogSheet
        log={editing}
        userId={userId}
        onClose={() => setEditing(null)}
        onChanged={() => {
          void load();
          onChanged();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
});

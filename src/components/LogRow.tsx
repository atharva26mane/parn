import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { formatTime } from '../lib/water';
import type { WaterLog } from '../db';

type Props = { log: WaterLog; editable: boolean; onPress: (log: WaterLog) => void };

/** One logged amount with its time. Tapping opens the edit sheet (only when the log can still change). */
export function LogRow({ log, editable, onPress }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const time = formatTime(new Date(log.logged_at));
  const label = editable
    ? t('water.rowEditLabel', { ml: log.amount_ml, time })
    : t('water.rowReadOnlyLabel', { ml: log.amount_ml, time });
  return (
    <Pressable
      onPress={() => onPress(log)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.colors.border : theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.sm },
      ]}
    >
      <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.rowAmount', { ml: log.amount_ml })}</Text>
      <View style={styles.right}>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{time}</Text>
        {editable ? null : <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('water.lockedShort')}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  right: { alignItems: 'flex-end' },
});

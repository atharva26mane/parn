import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable } from './kit';
import { useTheme } from '../theme';
import { formatTime } from '../lib/water';
import type { WaterLog } from '../db';

type Props = { log: WaterLog; editable: boolean; onPress: (log: WaterLog) => void };

/** One logged amount with its time, on the kit (Plus Jakarta, theme colours). Tapping opens the edit sheet; a log past the edit window says "Locked". */
export function LogRow({ log, editable, onPress }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const time = formatTime(new Date(log.logged_at));
  const label = editable
    ? t('water.rowEditLabel', { ml: log.amount_ml, time })
    : t('water.rowReadOnlyLabel', { ml: log.amount_ml, time });
  return (
    <Tappable label={label} onPress={() => onPress(log)} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.row, { borderRadius: radius.md }]} testID={`log-row-${log.id}`}>
      <KitText role="bodySemi" tabular style={styles.grow}>{t('water.rowAmount', { ml: log.amount_ml })}</KitText>
      <View style={styles.right}>
        <KitText size="label" tone="text2" tabular>{time}</KitText>
        {editable ? null : <KitText size="caption" tone="text3">{t('water.lockedShort')}</KitText>}
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end', gap: 2 },
});

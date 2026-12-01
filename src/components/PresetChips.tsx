import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { acceptTap } from '../lib/dailyActions';
import { useTheme } from '../theme';
import type { Preset } from '../db/types';

type Props = { presets: Preset[]; onUse: (preset: Preset) => void; onRemove: (preset: Preset) => void };

/** Up to 8 saved items. Tap logs it again; long-press asks before removing the chip. */
export function PresetChips({ presets, onUse, onRemove }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (presets.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{t('log.presets')}</Text>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('log.presetsHelp')}</Text>
      <View style={styles.row}>
        {presets.map((p) => {
          const label = p.dose ? `${p.text}, ${p.dose}` : p.text;
          return (
            <Pressable
              key={p.id}
              onPress={() => { if (acceptTap(`preset:${p.id}`)) onUse(p); }}
              onLongPress={() => Alert.alert(t('log.removeTitle'), t('log.removeBody'), [
                { text: t('water.cancel'), style: 'cancel' },
                { text: t('log.remove'), style: 'destructive', onPress: () => onRemove(p) },
              ])}
              accessibilityRole="button"
              accessibilityLabel={t('log.presetLabel', { text: label })}
              accessibilityHint={t('log.presetHint')}
              style={[styles.chip, { borderColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 44) }]}
            >
              <Text numberOfLines={2} style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '600' }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center', maxWidth: '100%' },
});

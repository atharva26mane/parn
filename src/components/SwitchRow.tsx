import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';

/** A settings row with an on/off switch. The state is also written as text, never colour alone. */
export function SwitchRow({ title, description, value, onValueChange }: { title: string; description: string; value: boolean; onValueChange: (next: boolean) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderColor: theme.colors.border, minHeight: theme.touchTarget + 12 }]}>
      <View style={styles.text}>
        <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{title}</Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{description}</Text>
      </View>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{value ? t('common.on') : t('common.off')}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={`${title}. ${description}`}
        trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
        thumbColor={theme.colors.surface}
        style={{ minHeight: theme.touchTarget, minWidth: theme.touchTarget }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { paddingVertical: 10, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }, text: { flex: 1, gap: 2 } });

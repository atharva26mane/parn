import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';

/** Shown in Settings when Android has notifications off for Parn. The button opens Android settings; it never asks again. */
export function PermissionCard({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View accessible accessibilityRole="alert" accessibilityLabel={`${t('reminders.blocked.title')}. ${t('reminders.blocked.body')}`} style={[styles.card, { borderColor: theme.colors.warning, backgroundColor: theme.colors.surface, borderRadius: theme.radius.md }]}>
      <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '700' }}>{t('reminders.blocked.title')}</Text>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('reminders.blocked.body')}</Text>
      <Pressable onPress={onOpenSettings} accessibilityRole="button" accessibilityLabel={t('reminders.blocked.button')} style={[styles.button, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: theme.touchTarget }]}>
        <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body') }}>{t('reminders.blocked.button')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: 2, padding: 16, gap: 8 }, button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 } });

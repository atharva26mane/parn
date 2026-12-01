import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

/** Full-screen page with a title, an optional Back button and an X. */
export function ScreenFrame({ title, onBack, onClose, children }: { title: string; onBack?: () => void; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('quick.back')} style={styles.iconButton}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{'\u2039'}</Text>
          </Pressable>
        ) : <View style={styles.iconButton} />}
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text, fontSize: theme.font('title') }]}>{title}</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('quick.close')} style={styles.iconButton}>
          <Text style={{ color: theme.colors.text, fontSize: theme.font('title') }}>{'\u2715'}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontWeight: '700', textAlign: 'center' },
  content: { padding: 24, gap: 16 },
});

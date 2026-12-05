import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '../icons';
import { Button } from './ui/Button';
import { useTheme } from '../theme';

/** Shown once a day, the first time the water goal is reached. Fades in; no confetti, so it stays calm in battery saver. */
export function GoalCelebration({ visible, ml, onClose }: { visible: boolean; ml: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal accessibilityLabel={t('home.celebrate.label')} style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.sheet }]}>
          <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}><Icon name="water" size={44} color={colors.primary} filled /></View>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('heading'), fontWeight: '700', textAlign: 'center' }}>{t('home.celebrate.title')}</Text>
          <Text style={{ color: colors.muted, fontSize: font('body'), textAlign: 'center' }}>{t('home.celebrate.body', { ml })}</Text>
          <Button label={t('home.celebrate.ok')} onPress={onClose} style={styles.button} />
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#00000066', justifyContent: 'center', padding: 24 }, card: { padding: 24, alignItems: 'center', gap: 12 }, badge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' }, button: { alignSelf: 'stretch', marginTop: 8 } });

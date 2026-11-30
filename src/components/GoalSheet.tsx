import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { GOAL_MAX_ML, GOAL_MIN_ML } from '../plan/validate';

/** Asks for the daily goal in ml. Returns the number through onSave; the parent validates and saves. */
export function GoalSheet({ visible, initial, onClose, onSave }: { visible: boolean; initial: number; onClose: () => void; onSave: (ml: number) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState(false);

  function open() {
    setText(String(initial));
    setError(false);
  }

  function save() {
    const trimmed = text.trim();
    const ml = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || ml < GOAL_MIN_ML || ml > GOAL_MAX_ML) return setError(true);
    onSave(ml);
  }

  return (
    <Modal transparent visible={visible} animationType="slide" onShow={open} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.cancel')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md }]}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{t('settingsWater.goalTitle')}</Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('settingsWater.goalHelpInput')}</Text>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setError(false);
          }}
          keyboardType="number-pad"
          placeholder={t('settingsWater.goalPlaceholder')}
          placeholderTextColor={theme.colors.muted}
          accessibilityLabel={t('settingsWater.goalLabel')}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm }]}
        />
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('caption') }}>{t('plan.errors.goal')}</Text> : null}
        <Pressable onPress={save} accessibilityRole="button" accessibilityLabel={t('water.save')} style={[styles.button, { minHeight: theme.touchTarget, backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill }]}>
          <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('water.save')}</Text>
        </Pressable>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('water.cancel')} style={[styles.button, { minHeight: theme.touchTarget, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.pill }]}>
          <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.cancel')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' },
  sheet: { gap: 12, padding: 24 },
  input: { minHeight: 44, borderWidth: 1, paddingHorizontal: 12 },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});

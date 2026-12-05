import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { requestAccountDeletion } from '../lib/account';
import { useTheme } from '../theme';

const newCode = () => String(1000 + Math.floor(Math.random() * 9000));
type Props = { visible: boolean; userId: string; onClose: () => void; onDeleted: () => void };

/** Plain warning, a confirmation code to type, one red Delete button. Deletion happens on the server after 7 days. */
export function DeleteAccountScreen({ visible, userId, onClose, onDeleted }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState(newCode);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  if (!visible) return null;

  async function confirm() {
    if (typed.trim() !== code) { setError(t('deleteAccount.wrong')); return; }
    setBusy(true);
    const ok = await requestAccountDeletion(userId);
    setBusy(false);
    if (!ok) { setError(t('deleteAccount.failed')); return; }
    setTyped('');
    onDeleted();
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView contentContainerStyle={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 48, textAlign: 'center' }}>⚠️</Text>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('heading'), fontWeight: '700', textAlign: 'center' }}>{t('deleteAccount.title')}</Text>
        <Text style={{ color: colors.text, fontSize: font('body') }}>{t('deleteAccount.body')}</Text>
        <TextField label={t('deleteAccount.code', { code })} accessibilityLabel={t('deleteAccount.codeLabel')} value={typed} onChangeText={(v) => { setTyped(v); setError(undefined); }} keyboardType="number-pad" maxLength={4} error={error} />
        <Button variant="danger" label={t('deleteAccount.delete')} onPress={() => void confirm()} loading={busy} />
        <Button variant="text" label={t('deleteAccount.cancel')} onPress={() => { setTyped(''); setError(undefined); setCode(newCode()); onClose(); }} />
      </ScrollView>
    </Modal>
  );
}
const styles = StyleSheet.create({ root: { flexGrow: 1, paddingHorizontal: 24, gap: 16 } });

// Delete account: a plain warning, a 4-digit code to type, one red button. The server deletes after 7 days;
// signing in again before then cancels it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, KitText, TextField } from '../components/kit';
import type { DeletionResult } from '../lib/account';

/** A new 4-digit confirmation code. Called when the sheet opens, never while drawing. */
export function newDeleteCode(): string {
  return String(1000 + Math.floor(Math.random() * 9000));
}

type Props = { visible: boolean; code: string; onClose: () => void; onDelete: () => Promise<DeletionResult> };

export function DeleteAccountSheet({ visible, code, onClose, onDelete }: Props) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (typed.trim() !== code) { setError(t('deleteAccount.wrongCode')); return; }
    setBusy(true);
    const result = await onDelete();
    setBusy(false);
    if (result !== 'ok') setError(t(`deleteAccount.${result}`));
  }

  function close() {
    if (busy) return;
    setTyped('');
    setError(undefined);
    onClose();
  }

  return (
    <BottomSheet visible={visible} onClose={close} title={t('deleteAccount.title')} testID="delete-account-sheet">
      <View style={styles.body}>
        <KitText>{t('deleteAccount.body')}</KitText>
        <KitText role="bodySemi">{t('deleteAccount.phoneOnly')}</KitText>
        <TextField label={t('deleteAccount.codeLabel', { code })} value={typed} onChangeText={(v) => { setTyped(v); setError(undefined); }} keyboardType="number-pad" maxLength={4} error={error} testID="delete-account-code" />
        <Button variant="danger" full label={t('deleteAccount.confirm')} loading={busy} onPress={() => void confirm()} testID="delete-account-confirm" />
        <Button variant="secondary" full label={t('common.cancel')} disabled={busy} onPress={close} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 12, paddingBottom: 8 } });

import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { sendFeedback } from '../lib/account';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { useTheme } from '../theme';

type Props = { kind: 'feature' | 'bug' | null; userId: string; onClose: () => void };

/** Short feedback form: a few words, Send. Screenshot is not included yet. */
export function FeedbackSheet({ kind, userId, onClose }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const close = () => { setText(''); setError(undefined); onClose(); };

  async function send() {
    if (!kind || busy) return;
    if (!text.trim()) { setError(t('feedback.empty')); return; }
    setBusy(true);
    const ok = await sendFeedback(userId, kind, text, Constants.expoConfig?.version ?? '');
    setBusy(false);
    if (!ok) { setError(t('feedback.offline')); return; }
    showToast('success', t('feedback.sent'));
    close();
  }

  return (
    <BottomSheet visible={kind !== null} onClose={close} accessibilityLabel={kind ? t(`feedback.${kind}`) : ''}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{kind ? t(`feedback.${kind}`) : ''}</Text>
      <TextField label={t('feedback.label')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} multiline maxLength={1000} error={error} />
      <Text style={{ color: colors.muted, fontSize: font('caption'), marginTop: 8 }}>{t('feedback.note')}</Text>
      <Button label={t('feedback.send')} onPress={() => void send()} loading={busy} style={{ marginTop: 16 }} />
    </BottomSheet>
  );
}

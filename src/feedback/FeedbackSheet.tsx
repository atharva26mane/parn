// The "Send feedback" sheet (Daily Log Next features/feedback). Parn also asks whether it is an idea or a problem,
// because its server table keeps that. The box starts empty each time.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { BottomSheet, Button, KitText, SegmentedControl, TextField, useToast } from '../components/kit';
import { supabase } from '../lib/supabase';
import { FEEDBACK_MAX, sendFeedback, type FeedbackKind, type InsertFeedback } from './feedback';

const liveInsert: InsertFeedback = async (row) => (await supabase.from('feedback').insert(row)).error?.message ?? null;

export function FeedbackSheet({ visible, onClose, userId, insert = liveInsert }: { visible: boolean; onClose: () => void; userId: string; insert?: InsertFeedback }) {
  const { t } = useTranslation();
  const pageToast = useToast();
  // A new body each time the sheet opens, so the box starts empty.
  const [round, setRound] = useState(0);
  const close = () => {
    setRound((n) => n + 1);
    onClose();
  };
  return (
    <BottomSheet visible={visible} onClose={close} title={t('feedback.title')} testID="feedback-sheet" toasts>
      <FeedbackBody
        key={round}
        userId={userId}
        insert={insert}
        onSent={() => {
          close();
          pageToast({ message: t('feedback.sent'), kind: 'success' });
        }}
      />
    </BottomSheet>
  );
}

function FeedbackBody({ userId, insert, onSent }: { userId: string; insert: InsertFeedback; onSent: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [kind, setKind] = useState<FeedbackKind>('feature');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const r = await sendFeedback(insert, userId, kind, text, Constants.expoConfig?.version ?? '');
    setBusy(false);
    if (r === 'sent') onSent();
    else toast({ message: t(`feedback.${r}`), kind: 'warning' });
  };

  return (
    <View style={styles.body}>
      <KitText size="label" tone="text2">{t('feedback.note')}</KitText>
      <SegmentedControl
        label={t('feedback.kind')}
        options={[{ value: 'feature', label: t('feedback.idea') }, { value: 'bug', label: t('feedback.problem') }]}
        value={kind}
        onChange={setKind}
        testID="feedback-kind"
      />
      <TextField label={t('feedback.label')} value={text} onChangeText={setText} placeholder={t('feedback.placeholder')} maxLength={FEEDBACK_MAX} multiline testID="feedback-text" />
      <Button full label={t('feedback.send')} loading={busy} onPress={() => void send()} testID="feedback-send" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
});

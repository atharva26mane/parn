import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canEdit, type WaterLog } from '../db';
import { useTheme } from '../theme';
import { changeWater, removeWater } from '../lib/waterActions';
import { offerUndo } from '../lib/undoBus';
import { formatDate, formatTime, parseCustomAmount, resolveLogTime, type InputError } from '../lib/water';
import { inputErrorText } from './inputError';

type Props = {
  log: WaterLog | null;
  userId: string;
  onClose: () => void;
  onChanged: () => void;
};

/** Edit the amount, date and time of a log, or delete it (soft delete after a confirm). */
export function EditLogSheet(props: Props) {
  if (!props.log) return null;
  return <EditForm key={props.log.id} {...props} log={props.log} />;
}

function EditForm({ log, userId, onClose, onChanged }: Omit<Props, 'log'> & { log: WaterLog }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const at = new Date(log.logged_at);
  const [amount, setAmount] = useState(String(log.amount_ml));
  const [date, setDate] = useState(formatDate(at));
  const [time, setTime] = useState(formatTime(at));
  const [error, setError] = useState<InputError | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const editable = canEdit(log);

  async function save() {
    const parsedAmount = parseCustomAmount(amount);
    if (!parsedAmount.ok) return setError(parsedAmount.error);
    const parsedTime = resolveLogTime(date, time, new Date());
    if (!parsedTime.ok) return setError(parsedTime.error);
    try {
      await changeWater(userId, log.id, { amountMl: parsedAmount.value, loggedAt: parsedTime.value });
      onChanged();
      onClose();
    } catch {
      setSaveFailed(true);
    }
  }

  function confirmDelete() {
    const id = log.id;
    Alert.alert(t('water.deleteConfirmTitle'), t('water.deleteConfirmBody'), [
      { text: t('water.cancel'), style: 'cancel' },
      {
        text: t('water.delete'),
        style: 'destructive',
        onPress: () => {
          void removeWater(userId, id)
            .then(() => {
              offerUndo({ kind: 'water', id, action: 'deleted' });
              onChanged();
              onClose();
            })
            .catch(() => setSaveFailed(true));
        },
      },
    ]);
  }

  const input = [styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm }];

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.cancel')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
            {t('water.editTitle')}
          </Text>

          {editable ? (
            <>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.amountLabel')}</Text>
              <TextInput value={amount} onChangeText={(v) => { setAmount(v); setError(null); }} keyboardType="number-pad" accessibilityLabel={t('water.amountLabel')} style={input} />
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.dateLabel')}</Text>
              <TextInput value={date} onChangeText={(v) => { setDate(v); setError(null); }} keyboardType="numbers-and-punctuation" accessibilityLabel={t('water.dateLabel')} placeholder="2026-11-29" placeholderTextColor={theme.colors.muted} style={input} />
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.timeEntry')}</Text>
              <TextInput value={time} onChangeText={(v) => { setTime(v); setError(null); }} keyboardType="numbers-and-punctuation" accessibilityLabel={t('water.timeEntry')} placeholder="08:30" placeholderTextColor={theme.colors.muted} style={input} />
              {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('caption') }}>{inputErrorText(t, error)}</Text> : null}
              {saveFailed ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('water.saveFailed')}</Text> : null}
              <Pressable onPress={save} accessibilityRole="button" style={[styles.button, { backgroundColor: theme.colors.primary }]}>
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('water.save')}</Text>
              </Pressable>
              <Pressable onPress={confirmDelete} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.warning }]}>
                <Text style={{ color: theme.colors.warning, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.delete')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.rowAmount', { ml: log.amount_ml })}</Text>
              <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('water.readOnly')}</Text>
            </>
          )}

          <Pressable onPress={onClose} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.close')}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: { maxHeight: '90%' },
  content: { gap: 12, padding: 24 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 12 },
  button: { minHeight: 48, borderWidth: 1, borderColor: 'transparent', borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});

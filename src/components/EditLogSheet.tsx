import { useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { canEdit, type WaterLog } from '../db';
import { changeWater, removeWater } from '../lib/waterActions';
import { formatDate, formatTime, parseCustomAmount, resolveLogTime, type InputError } from '../lib/water';
import { BottomSheet, Button, KitText, TextField } from './kit';
import { inputErrorText } from './inputError';

type Props = {
  log: WaterLog | null;
  userId: string;
  onClose: () => void;
  onChanged: () => void;
};

/** Which field an error belongs to, so it shows under that box (Daily Log Next says an error in words under the box). */
export function errorField(error: InputError): 'amount' | 'date' | 'time' {
  if (error === 'amount') return 'amount';
  if (error === 'time') return 'time';
  return 'date';
}

/**
 * Daily Log Next's Edit entry sheet on the kit sheet: the amount, date and time of a water log,
 * with Delete, Cancel and Save in one row. Delete asks first, then soft deletes.
 */
export function EditLogSheet(props: Props) {
  const { t } = useTranslation();
  // Keep the last log on screen while the sheet slides away (React's "previous value" pattern).
  const [last, setLast] = useState(props.log);
  if (props.log && props.log !== last) setLast(props.log);
  return (
    <BottomSheet visible={!!props.log} onClose={props.onClose} title={t('water.editTitle')} testID="edit-log-sheet">
      {last ? <EditForm key={last.id} log={last} userId={props.userId} onClose={props.onClose} onChanged={props.onChanged} /> : null}
    </BottomSheet>
  );
}

function EditForm({ log, userId, onClose, onChanged }: Omit<Props, 'log'> & { log: WaterLog }) {
  const { t } = useTranslation();
  const at = new Date(log.logged_at);
  const [amount, setAmount] = useState(String(log.amount_ml));
  const [date, setDate] = useState(formatDate(at));
  const [time, setTime] = useState(formatTime(at));
  const [error, setError] = useState<InputError | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const editable = canEdit(log);

  function fail(e: InputError) {
    setError(e);
    AccessibilityInfo.announceForAccessibility(inputErrorText(t, e));
  }

  async function save() {
    const parsedAmount = parseCustomAmount(amount);
    if (!parsedAmount.ok) return fail(parsedAmount.error);
    const parsedTime = resolveLogTime(date, time, new Date());
    if (!parsedTime.ok) return fail(parsedTime.error);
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
              onChanged();
              onClose();
            })
            .catch(() => setSaveFailed(true));
        },
      },
    ]);
  }

  if (!editable) {
    return (
      <View style={styles.stack}>
        <KitText size="subhead" role="bodyBold" tabular>{t('water.rowAmount', { ml: log.amount_ml })}</KitText>
        <KitText size="label" tone="text2">{t('water.readOnly')}</KitText>
        <Button label={t('water.close')} variant="outline" full onPress={onClose} testID="edit-log-close" />
      </View>
    );
  }

  const field = error ? errorField(error) : null;
  const errorText = error ? inputErrorText(t, error) : undefined;
  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
  };

  return (
    <View style={styles.stack}>
      <TextField label={t('water.amountLabel')} value={amount} onChangeText={edit(setAmount)} keyboardType="number-pad" error={field === 'amount' ? errorText : undefined} testID="edit-log-amount" />
      <TextField label={t('water.dateLabel')} value={date} onChangeText={edit(setDate)} keyboardType="numbers-and-punctuation" placeholder="2026-11-29" error={field === 'date' ? errorText : undefined} testID="edit-log-date" />
      <TextField label={t('water.timeEntry')} value={time} onChangeText={edit(setTime)} keyboardType="numbers-and-punctuation" placeholder="08:30" error={field === 'time' ? errorText : undefined} testID="edit-log-time" />
      {saveFailed ? (
        <View accessibilityLiveRegion="polite">
          <KitText size="label" role="bodySemi" tone="bad">{t('water.saveFailed')}</KitText>
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label={t('water.delete')} variant="danger" full onPress={confirmDelete} testID="edit-log-delete" />
        </View>
        <View style={styles.action}>
          <Button label={t('water.cancel')} variant="outline" full onPress={onClose} testID="edit-log-cancel" />
        </View>
        <View style={styles.save}>
          <Button label={t('water.save')} variant="primary" full onPress={() => void save()} testID="edit-log-save" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  action: { flex: 1, minWidth: 0 },
  save: { flex: 1.4, minWidth: 0 },
});

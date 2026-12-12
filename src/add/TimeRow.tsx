import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, KitText, TextField } from '../components/kit';
import { formatTime, resolveTodayTime } from '../lib/water';
import { inputErrorText } from '../components/inputError';

/**
 * "Time: Now" with a Change time button. A typed time must be earlier today.
 * `read()` gives the chosen time (null = now), or undefined after showing an error.
 */
export function useTimeRow() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [chosen, setChosen] = useState<Date | null>(null);

  const read = (): Date | null | undefined => {
    if (!open) return chosen;
    const r = resolveTodayTime(text, new Date());
    if (!r.ok) { setError(inputErrorText(t, r.error)); return undefined; }
    setError(undefined);
    setChosen(r.value);
    setOpen(false);
    return r.value;
  };
  const reset = () => { setOpen(false); setText(''); setError(undefined); setChosen(null); };

  const node = (
    <View style={styles.row}>
      <KitText size="subhead" role="bodyMedium">{t('water.timeRow', { time: chosen ? formatTime(chosen) : t('water.timeNow') })}</KitText>
      {open ? <TextField label={t('water.timeEntry')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} placeholder="08:30" keyboardType="numbers-and-punctuation" error={error} onSubmitEditing={() => void read()} /> : null}
      <View style={styles.buttons}>
        {open ? <Button small variant="secondary" label={t('water.timeSet')} onPress={() => void read()} /> : null}
        <Button small variant="ghost" label={open || chosen ? t('water.timeUseNow') : t('water.timeChange')} onPress={() => (open || chosen ? reset() : setOpen(true))} />
      </View>
    </View>
  );
  return { node, read, reset };
}

const styles = StyleSheet.create({ row: { gap: 8 }, buttons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' } });

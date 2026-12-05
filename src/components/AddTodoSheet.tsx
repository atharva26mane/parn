import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addTodo, DailyLogError, getDb, LIMITS } from '../db';
import type { TodoDue } from '../db/types';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void; onSaved?: () => void };
const DUES: TodoDue[] = ['today', 'tomorrow', 'week'];

/** Add a to-do: a title and when. One Save button. Works offline (saved on the phone, synced later). */
export function AddTodoSheet({ visible, userId, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<TodoDue>('today');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await addTodo(await getDb(), userId, { title, due });
      emitWaterChanged();
      showToast('success', t('todo.saved'));
      setTitle('');
      setDue('today');
      setError(undefined);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e instanceof DailyLogError && e.code === 'tooLong' ? t('todo.tooLong') : t('todo.empty'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={t('todo.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('todo.title')}</Text>
      <TextField label={t('todo.what')} value={title} onChangeText={(v) => { setTitle(v); setError(undefined); }} maxLength={LIMITS.todo + 1} error={error} />
      <Text style={{ color: colors.muted, fontSize: font('caption'), marginTop: 16, marginBottom: 8 }}>{t('todo.when')}</Text>
      <View style={styles.chips}>{DUES.map((d) => <Chip key={d} label={t(`todo.${d}`)} selected={due === d} onPress={() => setDue(d)} />)}</View>
      <Button label={t('todo.save')} onPress={() => void save()} loading={busy} style={styles.save} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, save: { marginTop: 20 } });

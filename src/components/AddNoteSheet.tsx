import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addNote, DailyLogError, getDb, LIMITS } from '../db';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { FoodModeChips, type FoodMode } from './FoodModeChips';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void; onSwitch: (m: FoodMode) => void };

/** A free note with the time. Works offline. */
export function AddNoteSheet({ visible, userId, onClose, onSwitch }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const close = () => { setText(''); setError(undefined); onClose(); };

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await addNote(await getDb(), userId, { text });
      emitWaterChanged();
      showToast('success', t('note.added'));
      close();
    } catch (e) {
      setError(e instanceof DailyLogError && e.code === 'tooLong' ? t('note.tooLong') : t('note.empty'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('note.title')}>
      <FoodModeChips value="note" onChange={(m) => { if (m !== 'note') { close(); onSwitch(m); } }} />
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('note.title')}</Text>
      <TextField label={t('note.what')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} multiline maxLength={LIMITS.note + 1} error={error} />
      <Button label={t('note.save')} onPress={() => void save()} loading={busy} style={{ marginTop: 16 }} />
    </BottomSheet>
  );
}

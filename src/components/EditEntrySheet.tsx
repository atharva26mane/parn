import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ACTIVITY_KINDS, ACTIVITY_MINUTES, editEntry, getDb, MEALS, type EntryChanges } from '../db';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

export type EditTarget = { id: string; start: EntryChanges };
type Props = { target: EditTarget | null; userId: string; onClose: () => void };

/** Edit a food, supplement, note or activity entry. The form is keyed by entry, so it always starts from the saved values. */
export function EditEntrySheet({ target, userId, onClose }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  return (
    <BottomSheet visible={target !== null} onClose={onClose} accessibilityLabel={t('editEntry.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('editEntry.title')}</Text>
      {target ? <Form key={target.id} target={target} userId={userId} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ target, userId, onClose }: { target: EditTarget; userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState<EntryChanges>(target.start);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await editEntry(await getDb(), userId, target.id, v);
      emitWaterChanged();
      showToast('success', t('editEntry.saved'));
      onClose();
    } catch {
      setError(t('editEntry.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.gap}>
      {v.table === 'food_logs' ? (
        <>
          <View style={styles.chips}>{MEALS.map((m) => <Chip key={m} label={t(`food.${m}`)} selected={v.meal === m} onPress={() => setV({ ...v, meal: m })} />)}</View>
          <TextField label={t('food.what')} value={v.text} onChangeText={(text) => { setV({ ...v, text }); setError(undefined); }} multiline error={error} />
        </>
      ) : null}
      {v.table === 'supplement_logs' ? (
        <>
          <TextField label={t('supplement.name')} value={v.name} onChangeText={(name) => { setV({ ...v, name }); setError(undefined); }} error={error} />
          <TextField label={t('supplement.dose')} value={v.dose} onChangeText={(dose) => setV({ ...v, dose })} />
        </>
      ) : null}
      {v.table === 'notes' ? <TextField label={t('note.what')} value={v.text} onChangeText={(text) => { setV({ ...v, text }); setError(undefined); }} multiline error={error} /> : null}
      {v.table === 'activity_logs' ? (
        <>
          <View style={styles.chips}>{ACTIVITY_KINDS.map((k) => <Chip key={k} label={t(`activity.${k}`)} selected={v.kind === k} onPress={() => setV({ ...v, kind: k })} />)}</View>
          <View style={styles.chips}>{[...new Set([...ACTIVITY_MINUTES, v.minutes])].sort((a, b) => a - b).map((m) => <Chip key={m} label={t('activity.min', { n: m })} selected={v.minutes === m} onPress={() => setV({ ...v, minutes: m })} />)}</View>
          {error ? <Text accessibilityLiveRegion="polite">{error}</Text> : null}
        </>
      ) : null}
      <Button label={t('editEntry.save')} onPress={() => void save()} loading={busy} />
    </View>
  );
}
const styles = StyleSheet.create({ gap: { gap: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } });

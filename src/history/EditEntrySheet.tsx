// The sheet that changes a past food, medicine, activity, note or sleep entry. Saving shows a 5-second undo.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, KitText, MoodPicker, SegmentedControl, Stepper, TextField, useToast } from '../components/kit';
import { LIMITS, getDb } from '../db';
import type { ActivityKind, Meal } from '../db/types';
import { haptic } from '../lib/haptics';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import type { LoggedRow } from '../home/LoggedCard';
import { checkDraft, draftOf, saveEdit, type Draft, type DraftError } from './editEntry';

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const KINDS: ActivityKind[] = ['walk', 'run', 'gym', 'other'];

type Props = { userId: string; row: LoggedRow | null; day: string; visible: boolean; onClose: () => void };

/** Give it a new `key` for each row, so the form starts from that row's values. */
export function EditEntrySheet({ userId, row, day, visible, onClose }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(() => (row ? draftOf(row) : null));
  const [error, setError] = useState<DraftError | 'failed' | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => (d ? ({ ...d, ...patch } as Draft) : d));
    setError(null);
  };

  async function save() {
    if (!row || !draft) return;
    const bad = checkDraft(draft);
    if (bad) { haptic.warn(); setError(bad); return; }
    setSaving(true);
    try {
      const db = await getDb();
      const undo = await saveEdit(db, userId, row, day, draft);
      const changed = draft.table === 'sleep_logs' ? emitWaterChanged : emitDayChanged; // sleep changes the water plan
      changed();
      haptic.success();
      onClose();
      toast({ message: t('history.edit.saved'), kind: 'success', actionLabel: t('home.undo'), onAction: () => void undo().then(changed) });
    } catch {
      haptic.warn();
      setError('failed');
    } finally {
      setSaving(false);
    }
  }

  const timeError = error === 'time' ? t('history.edit.timeError') : undefined;
  const required = error === 'required' ? t('add.form.required') : undefined;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('history.edit.title')} testID="history-edit">
      {draft ? (
        <View style={styles.wrap}>
          {draft.table === 'food_logs' ? (
            <>
              <SegmentedControl label={t('add.food.meal')} options={MEALS.map((m) => ({ value: m, label: t(`home.meal.${m}`) }))} value={draft.meal} onChange={(meal) => set({ meal })} />
              <TextField label={t('add.food.what')} value={draft.text} onChangeText={(text) => set({ text })} maxLength={LIMITS.food} error={required} testID="edit-text" />
            </>
          ) : null}
          {draft.table === 'supplement_logs' ? (
            <>
              <TextField label={t('add.meds.name')} value={draft.name} onChangeText={(name) => set({ name })} maxLength={LIMITS.supplementName} error={required} testID="edit-text" />
              <TextField label={t('add.meds.dose')} value={draft.dose} onChangeText={(dose) => set({ dose })} maxLength={LIMITS.dose} />
            </>
          ) : null}
          {draft.table === 'activity_logs' ? (
            <>
              <SegmentedControl label={t('add.activity.kind')} options={KINDS.map((k) => ({ value: k, label: t(`home.activity.${k}`) }))} value={draft.kind} onChange={(kind) => set({ kind })} />
              <Stepper label={t('add.activity.minutes')} value={draft.minutes} onChange={(minutes) => set({ minutes })} step={5} min={5} max={600} format={(v) => t('add.activity.minutesValue', { minutes: v })} />
            </>
          ) : null}
          {draft.table === 'notes' ? (
            <TextField label={t('add.note.label')} value={draft.text} onChangeText={(text) => set({ text })} maxLength={LIMITS.note} multiline error={required} testID="edit-text" />
          ) : null}
          {draft.table === 'entries' ? (
            <TextField label={t('add.entry.what')} value={draft.text} onChangeText={(text) => set({ text })} maxLength={LIMITS.entry} error={required} testID="edit-text" />
          ) : null}
          {draft.table === 'sleep_logs' ? (
            <>
              <MoodPicker value={draft.quality} onChange={(quality) => set({ quality })} labels={t('mood.labels', { returnObjects: true }) as string[]} label={t('mood.sleepAsk')} />
              <View style={styles.times}>
                <View style={styles.grow}><TextField label={t('welcome.bed')} value={draft.bed} onChangeText={(bed) => set({ bed })} placeholder="23:00" keyboardType="numbers-and-punctuation" error={timeError} testID="edit-bed" /></View>
                <View style={styles.grow}><TextField label={t('welcome.wake')} value={draft.wake} onChangeText={(wake) => set({ wake })} placeholder="07:00" keyboardType="numbers-and-punctuation" error={timeError} testID="edit-wake" /></View>
              </View>
            </>
          ) : (
            <TextField label={t('history.edit.time')} value={draft.time} onChangeText={(time) => set({ time })} placeholder="08:30" keyboardType="numbers-and-punctuation" error={timeError} testID="edit-time" />
          )}
          {error === 'failed' ? <View accessibilityLiveRegion="polite"><KitText tone="bad">{t('history.edit.failed')}</KitText></View> : null}
          <View style={styles.buttons}>
            <View style={styles.grow}><Button full variant="secondary" label={t('history.edit.cancel')} onPress={onClose} /></View>
            <View style={styles.grow}><Button full label={t('history.edit.save')} onPress={() => void save()} loading={saving} testID="edit-save" /></View>
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  times: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', gap: 12 },
});

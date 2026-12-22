// Medicines, as in Daily Log Next (Settings → Tracking → Medicines): the list with each dose line and stock, an Edit
// button per medicine, Add medicine, and a form with name, dose, dose times, days, how many you have and when it runs low.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, IconButton, Icons, KitText, TextField, useToast } from '../components/kit';
import { TrackIcon, TrackList, TrackRow } from './TrackList';
import { getDb } from '../db';
import { deleteMed, saveMed } from '../db/track';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { ADD_TIME, cleanTime, doseText, FIRST_TIME, isLow, MED_DOSE_MAX, MED_MAX_TIMES, MED_NAME_MAX, medCheck, type Med } from '../dln/track/meds';
import { DayButtons, DeleteButton, TimeBox } from '../reminders/ReminderParts';
import { pickedDays, pickedFrom } from '../reminders/sheet';
import { emitRemindersChanged } from '../reminders/events';
import { clock, trackDays } from './text';
import { useTrack } from './useTrack';

type Props = { visible: boolean; onClose: () => void; userId: string; today: string };

export function MedsSheet(props: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title={t('track.meds.title')} testID="meds-sheet" toasts>
      {props.visible ? <Body {...props} /> : null}
    </BottomSheet>
  );
}

type Form = { id: string; name: string; dose: string; times: string[]; days: Record<number, boolean>; stock: string; low: string };
const emptyForm = (): Form => ({ id: '', name: '', dose: '', times: [FIRST_TIME], days: {}, stock: '', low: '' });
const formOf = (m: Med): Form => ({ id: m.id, name: m.name, dose: m.dose, times: m.times.slice(), days: pickedFrom(m.days), stock: m.stock == null ? '' : String(m.stock), low: m.low == null ? '' : String(m.low) });

/** "1 tablet at 9:00 am, 9:00 pm, every day. 4 left, running low" */
export function medLine(t: ReturnType<typeof useTranslation>['t'], m: Med): string {
  let s = t('track.meds.line', { what: doseText(m), times: m.times.map(clock).join(', '), days: trackDays(t, m.days).toLowerCase() });
  if (m.stock != null) s += t('track.meds.left', { count: m.stock });
  if (isLow(m)) s += t('track.meds.lowTail');
  return s;
}

function Body({ userId, today }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { data, changed } = useTrack(userId, today);
  const [edit, setEdit] = useState<Form | null>(null);
  return (
    <>
      {edit ? (
        <MedForm f={edit} userId={userId} onDone={() => setEdit(null)} onSaved={changed} />
      ) : (
        <>
          {data.meds.length ? (
            <TrackList testID="meds-list">
              {data.meds.map((m) => (
                <TrackRow
                  key={m.id}
                  testID={`med-row-${m.id}`}
                  lead={<TrackIcon><Icons.Pill size={size.iconSm} color={colors.accent} /></TrackIcon>}
                  title={m.name}
                  sub={medLine(t, m)}
                  end={<Button variant="ghost" label={t('track.edit')} hint={t('track.editOf', { name: m.name })} onPress={() => setEdit(formOf(m))} testID={`med-edit-${m.id}`} />}
                />
              ))}
            </TrackList>
          ) : <View testID="meds-list"><KitText size="caption" tone="text2">{t('track.meds.empty')}</KitText></View>}
          <Button full label={t('track.meds.add')} onPress={() => setEdit(emptyForm())} testID="med-add" />
        </>
      )}
      <KitText size="caption" tone="text2" style={styles.note}>{t('track.meds.note')}</KitText>
    </>
  );
}

function MedForm({ f, userId, onDone, onSaved }: { f: Form; userId: string; onDone: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [v, setV] = useState(f);
  const [err, setErr] = useState('');
  const set = (p: Partial<Form>) => setV((x) => ({ ...x, ...p }));
  const after = () => { emitRemindersChanged(); onSaved(); onDone(); };
  const save = async () => {
    const e = medCheck(v);
    if (e) { setErr(t(`track.meds.err.${e}`, { max: MED_MAX_TIMES })); haptic.warn(); return; }
    try {
      await saveMed(await getDb(), userId, { id: v.id || undefined, name: v.name, dose: v.dose, times: v.times.map(cleanTime), days: pickedDays(v.days), stock: v.stock.trim() ? Number(v.stock) : null, low: v.low.trim() ? Number(v.low) : null });
      haptic.success();
      after();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  const del = async () => {
    try {
      await deleteMed(await getDb(), userId, v.id);
      toast({ message: t('track.meds.deleted') });
      after();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  return (
    <View style={styles.form} testID="med-form">
      <TextField label={t('track.name')} value={v.name} onChangeText={(name) => set({ name: name.slice(0, MED_NAME_MAX) })} testID="med-name" />
      <TextField label={t('track.meds.dose')} value={v.dose} onChangeText={(dose) => set({ dose: dose.slice(0, MED_DOSE_MAX) })} placeholder={t('track.meds.dosePlaceholder')} testID="med-dose" />
      <View style={styles.block}>
        <KitText size="label" role="bodySemi" tone="text2">{t('track.meds.times')}</KitText>
        <View style={styles.times}>
          {v.times.map((time, i) => (
            <View key={i} style={styles.timeRow}>
              <TimeBox value={time} onChange={(x) => set({ times: v.times.map((y, j) => (j === i ? x : y)) })} label={t('track.meds.time', { n: i + 1 })} testID={`med-time-${i}`} />
              {v.times.length > 1 ? <IconButton icon={Icons.X} label={t('track.meds.removeTime', { n: i + 1 })} variant="plain" onPress={() => set({ times: v.times.filter((_, j) => j !== i) })} testID={`med-time-x-${i}`} /> : null}
            </View>
          ))}
          {v.times.length < MED_MAX_TIMES ? <Button variant="ghost" label={t('track.meds.addTime')} onPress={() => set({ times: v.times.concat(ADD_TIME) })} testID="med-add-time" /> : null}
        </View>
      </View>
      <View style={styles.block}>
        <KitText size="label" role="bodySemi" tone="text2">{t('track.days')}</KitText>
        <DayButtons picked={v.days} onToggle={(d) => set({ days: { ...v.days, [d]: !v.days[d] } })} testID="med-days" />
      </View>
      <View style={styles.pair}>
        <View style={styles.grow}><TextField label={t('track.meds.stock')} value={v.stock} onChangeText={(stock) => set({ stock: stock.slice(0, 5) })} placeholder="30" keyboardType="number-pad" testID="med-stock" /></View>
        <View style={styles.grow}><TextField label={t('track.meds.low')} value={v.low} onChangeText={(low) => set({ low: low.slice(0, 4) })} placeholder="5" keyboardType="number-pad" testID="med-low" /></View>
      </View>
      {err ? <View accessibilityRole="alert" accessibilityLiveRegion="polite"><KitText size="label" tone="bad">{err}</KitText></View> : null}
      <View style={styles.buttons}>
        <Button label={t('track.save')} onPress={() => void save()} testID="med-save" />
        {v.id ? <DeleteButton onDelete={() => void del()} testID="med-delete" /> : null}
        <Button variant="ghost" label={t('track.cancel')} onPress={onDone} testID="med-cancel" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: -4 },
  // Daily Log Next's .tk-form: 12 between the fields.
  form: { gap: 12, paddingVertical: 8 },
  block: { gap: 8 },
  times: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pair: { flexDirection: 'row', gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
});

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { addReminder, getDb } from '../db';
import type { ReminderRepeat } from '../db/types';
import { resyncCustomReminders } from '../reminders/customSync';
import { notificationsAllowed } from '../reminders/sync';
import { formatTime } from '../lib/water';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void; onSaved?: () => void };
const nextHour = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return formatTime(d); };

/** Title, time, Once or Every day, Save. Saved on the phone first, then scheduled; works offline. */
export function AddReminderSheet({ visible, userId, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(nextHour);
  const [repeat, setRepeat] = useState<ReminderRepeat>('once');
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const close = () => { setTitle(''); setTime(nextHour()); setRepeat('once'); setError(undefined); onClose(); };

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await addReminder(await getDb(), userId, { title, time, repeat });
      await resyncCustomReminders(userId).catch(() => undefined);
      const allowed = await notificationsAllowed().catch(() => true);
      showToast(allowed ? 'success' : 'warning', allowed ? t('customReminder.saved', { time }) : t('customReminder.blocked'));
      onSaved?.();
      close();
    } catch {
      setError(t('customReminder.empty'));
    } finally {
      setBusy(false);
    }
  }

  const [h, m] = time.split(':').map(Number);
  const pickerValue = new Date();
  pickerValue.setHours(h, m, 0, 0);
  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('customReminder.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('customReminder.title')}</Text>
      <TextField label={t('customReminder.what')} value={title} onChangeText={(v) => { setTitle(v); setError(undefined); }} maxLength={121} error={error} />
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('customReminder.time')}</Text>
      <View style={[styles.timeRow, { borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]}>
        <Text style={{ color: colors.text, fontSize: font('heading'), fontWeight: '700', flex: 1 }}>{time}</Text>
        <Button variant="text" label={t('customReminder.pickTime')} onPress={() => setPicker(true)} />
      </View>
      {picker ? <DateTimePicker value={pickerValue} mode="time" is24Hour onChange={(_, d) => { setPicker(false); if (d) setTime(formatTime(d)); }} /> : null}
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('customReminder.repeat')}</Text>
      <View style={styles.chips}>{(['once', 'daily'] as ReminderRepeat[]).map((r) => <Chip key={r} label={t(`customReminder.${r}`)} selected={repeat === r} onPress={() => setRepeat(r)} />)}</View>
      <Button label={t('customReminder.save')} onPress={() => void save()} loading={busy} style={styles.save} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ label: { marginTop: 14, marginBottom: 8 }, timeRow: { minHeight: 60, borderWidth: 1.5, paddingLeft: 16, flexDirection: 'row', alignItems: 'center' }, chips: { flexDirection: 'row', gap: 10 }, save: { marginTop: 20 } });

// A small check-in card on Home at the right moments of the day (morning, each meal, evening).
// Which one shows comes from Daily Log's check-in windows (logic/checkinSlots.ts). Answers stay on this phone.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addNote, deleteEntry, getDb } from '../db';
import { Button, Card, Chip, Icons, KitText, useToast } from '../components/kit';
import { emitDayChanged } from '../lib/dayEvents';
import { MOODS } from '../logic/trackSignal';
import type { SlotId } from '../logic/checkinSlots';
import { markSlot } from './prefs';

export type AddTarget = { panel: 'food'; meal: 'breakfast' | 'lunch' | 'dinner' } | { panel: 'signal' };

type Props = { userId: string; today: string; slot: SlotId; onStartMorning: () => void; onAdd: (target: AddTarget) => void };

export function CheckInCard({ userId, today, slot, onStartMorning, onAdd }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const putAway = async () => {
    await markSlot(await getDb(), userId, today, slot);
    emitDayChanged();
  };
  const saveMood = async (mood: (typeof MOODS)[number]) => {
    const db = await getDb();
    const note = await addNote(db, userId, { text: t('home.checkin.dayNote', { mood: t(`home.mood.${mood}`) }) });
    await markSlot(db, userId, today, slot);
    emitDayChanged();
    toast({ message: t('home.checkin.saved'), kind: 'success', actionLabel: t('home.undo'), onAction: () => void deleteEntry(db, userId, 'notes', note.id).then(emitDayChanged) });
  };

  let body;
  if (slot === 'wake') {
    body = (
      <View style={styles.acts}>
        <Button variant="secondary" label={t('home.checkin.start')} icon={Icons.Sun} onPress={onStartMorning} />
        <Button variant="ghost" label={t('home.checkin.notToday')} onPress={() => void putAway()} />
      </View>
    );
  } else if (slot === 'sleep') {
    body = (
      <>
        <View style={styles.chips}>
          {MOODS.map((m) => (
            <Chip key={m} label={t(`home.mood.${m}`)} onPress={() => void saveMood(m)} />
          ))}
        </View>
        <View style={styles.acts}>
          <Button variant="ghost" small label={t('home.checkin.skip')} onPress={() => void putAway()} />
        </View>
      </>
    );
  } else {
    body = (
      <View style={styles.acts}>
        <Button variant="secondary" label={t('home.checkin.logMeal', { meal: t(`home.meal.${slot}`) })} icon={Icons.ForkKnife} onPress={() => onAdd({ panel: 'food', meal: slot })} />
        <Button variant="ghost" label={t('home.checkin.feel')} onPress={() => onAdd({ panel: 'signal' })} />
        <Button variant="ghost" label={t('home.checkin.skip')} onPress={() => void putAway()} />
      </View>
    );
  }
  return (
    <Card title={t(`home.checkin.title.${slot}`)} testID="home-checkin">
      <KitText tone="text2">{t(`home.checkin.text.${slot}`)}</KitText>
      {body}
    </Card>
  );
}

const styles = StyleSheet.create({
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
});

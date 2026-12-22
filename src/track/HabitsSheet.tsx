// Habits, as in Daily Log Next (Settings → Tracking → Habits): each habit with a tick when it is due today, its days,
// its streak (with a snowflake when a freeze kept it going) and Edit; Add habit; and a form with name, icon and days.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Glyph, KitText, Tappable, TextField, Tick, useToast } from '../components/kit';
import { TrackIcon, TrackList, TrackRow } from './TrackList';
import { getDb } from '../db';
import { deleteHabit, saveHabit, toggleHabit } from '../db/track';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { HABIT_ICONS, HABIT_MAX, HABIT_NAME_MAX, habitCheck, habitDue, habitStreak, type Habit, type HabitIcon } from '../dln/track/habits';
import { DayButtons, DeleteButton } from '../reminders/ReminderParts';
import { pickedDays, pickedFrom } from '../reminders/sheet';
import { trackDays } from './text';
import { Streak } from './Streak';
import { tickKey, useTrack } from './useTrack';

type Props = { visible: boolean; onClose: () => void; userId: string; today: string };

export function HabitsSheet(props: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title={t('track.habits.title')} testID="habits-sheet" toasts>
      {props.visible ? <Body {...props} /> : null}
    </BottomSheet>
  );
}

type Form = { id: string; name: string; icon: HabitIcon; days: Record<number, boolean> };
const ICON_COLS = 6;

function Body({ userId, today }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const toast = useToast();
  const { data, changed } = useTrack(userId, today);
  const [edit, setEdit] = useState<Form | null>(null);
  const tick = async (h: Habit) => {
    try {
      await toggleHabit(await getDb(), userId, h.id, today);
      changed();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  if (edit) return <HabitForm f={edit} list={data.habits} userId={userId} onDone={() => setEdit(null)} onSaved={changed} />;
  return (
    <>
      {data.habits.length ? (
        <TrackList testID="habits-list">
          {data.habits.map((h) => {
            const due = habitDue(h, today) && h.created <= today;
            const done = due && data.ticks.has(tickKey(h.id, today));
            const st = habitStreak(h, (k) => data.ticks.has(tickKey(h.id, k)), today);
            const days = trackDays(t, h.days);
            return (
              <TrackRow
                key={h.id}
                testID={`habit-row-${h.id}`}
                lead={due ? (
                  <Tick label={done ? t('track.habits.undo', { name: h.name }) : t('track.habits.done', { name: h.name })} checked={done} onChange={() => void tick(h)} testID={`habit-tick-${h.id}`} />
                ) : (
                  <TrackIcon><Glyph name={h.icon} size={size.iconSm} color={colors.accent} /></TrackIcon>
                )}
                title={h.name}
                sub={due ? days : t('track.habits.notToday', { days })}
                done={done}
                end={(
                  <>
                    <Streak n={st.n} frozen={st.frozen.length} />
                    <Button variant="ghost" label={t('track.edit')} hint={t('track.editOf', { name: h.name })} onPress={() => setEdit({ id: h.id, name: h.name, icon: h.icon, days: pickedFrom(h.days) })} testID={`habit-edit-${h.id}`} />
                  </>
                )}
              />
            );
          })}
        </TrackList>
      ) : <View testID="habits-list"><KitText size="caption" tone="text2">{t('track.habits.empty')}</KitText></View>}
      <KitText size="caption" tone="text2" style={styles.note}>{t('track.habits.note')}</KitText>
      <Button full label={t('track.habits.add')} onPress={() => setEdit({ id: '', name: '', icon: HABIT_ICONS[0], days: {} })} testID="habit-add" />
    </>
  );
}

function HabitForm({ f, list, userId, onDone, onSaved }: { f: Form; list: Habit[]; userId: string; onDone: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const toast = useToast();
  const [v, setV] = useState(f);
  const [err, setErr] = useState('');
  const set = (p: Partial<Form>) => setV((x) => ({ ...x, ...p }));
  const after = () => { onSaved(); onDone(); };
  const save = async () => {
    const e = habitCheck(v.name, list, v.id || undefined);
    if (e) { setErr(t(`track.habits.err.${e}`, { max: HABIT_MAX })); haptic.warn(); return; }
    try {
      await saveHabit(await getDb(), userId, { id: v.id || undefined, name: v.name, icon: v.icon, days: pickedDays(v.days) });
      haptic.success();
      after();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  const del = async () => {
    try {
      await deleteHabit(await getDb(), userId, v.id);
      toast({ message: t('track.habits.deleted') });
      after();
    } catch {
      toast({ message: t('track.failed'), kind: 'warning' });
    }
  };
  return (
    <View style={styles.form} testID="habit-form">
      <TextField label={t('track.name')} value={v.name} onChangeText={(name) => set({ name: name.slice(0, HABIT_NAME_MAX) })} placeholder={t('track.habits.namePlaceholder')} testID="habit-name" />
      <View style={styles.block}>
        <KitText size="label" role="bodySemi" tone="text2">{t('track.habits.icon')}</KitText>
        <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel={t('track.habits.icon')} testID="habit-icons">
          {Array.from({ length: Math.ceil(HABIT_ICONS.length / ICON_COLS) }, (_, r) => (
            <View key={r} style={styles.iconRow}>
              {Array.from({ length: ICON_COLS }, (_, c) => {
                const ic = HABIT_ICONS[r * ICON_COLS + c];
                if (!ic) return <View key={c} style={styles.pick} />;
                const on = v.icon === ic;
                return (
                  <Tappable key={ic} label={t(`track.habits.icons.${ic}`)} role="radio" state={{ selected: on, checked: on }} hapticKind="tick" onPress={() => set({ icon: ic })} pressedStyle={{ opacity: 0.8 }} style={[styles.pick, { borderRadius: radius.md, backgroundColor: on ? colors.accent : colors.surface2 }]} testID={`habit-icon-${ic}`}>
                    <Glyph name={ic} size={20} color={on ? colors.onAccent : colors.text2} />
                  </Tappable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
      <View style={styles.block}>
        <KitText size="label" role="bodySemi" tone="text2">{t('track.days')}</KitText>
        <DayButtons picked={v.days} onToggle={(d) => set({ days: { ...v.days, [d]: !v.days[d] } })} testID="habit-days" />
      </View>
      {err ? <View accessibilityRole="alert" accessibilityLiveRegion="polite"><KitText size="label" tone="bad">{err}</KitText></View> : null}
      <View style={styles.buttons}>
        <Button label={t('track.save')} onPress={() => void save()} testID="habit-save" />
        {v.id ? <DeleteButton onDelete={() => void del()} testID="habit-delete" /> : null}
        <Button variant="ghost" label={t('track.cancel')} onPress={onDone} testID="habit-cancel" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: -4 },
  // Daily Log Next's .tk-form: 12 between the fields.
  form: { gap: 12, paddingVertical: 8 },
  block: { gap: 8 },
  // Daily Log Next's .tk-icons: six to a row sharing the width, the picked one filled with the accent.
  icons: { gap: 8 },
  iconRow: { flexDirection: 'row', gap: 8 },
  pick: { flex: 1, height: size.tap, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
});

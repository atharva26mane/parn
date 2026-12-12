// The small forms behind the + sheet's tiles. Each builds a save and hands it to the sheet, which saves it with a 5-second undo.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Chip, SegmentedControl, Stepper, TextField } from '../components/kit';
import { LIMITS, type ActivityKind, type Meal, type TodoDue } from '../db';
import { haptic } from '../lib/haptics';
import type { SaveOp } from '../home/cardSave';
import { mealFor } from '../home/cardSave';
import { MOODS } from '../logic/trackSignal';
import { useTimeRow } from './TimeRow';

type Save = (ops: SaveOp[]) => void;

function useRequired() {
  const { t } = useTranslation();
  const [error, setError] = useState<string | undefined>();
  const check = (v: string) => {
    if (v.trim()) { setError(undefined); return true; }
    haptic.warn();
    setError(t('add.form.required'));
    return false;
  };
  return { error, check, clear: () => setError(undefined) };
}

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export function FoodPanel({ meal: start, onSave }: { meal?: Meal; onSave: Save }) {
  const { t } = useTranslation();
  const [meal, setMeal] = useState<Meal>(start ?? mealFor('', new Date()));
  const [text, setText] = useState('');
  const req = useRequired();
  const time = useTimeRow();
  const save = () => {
    if (!req.check(text)) return;
    const at = time.read();
    if (at !== undefined) onSave([{ table: 'food', meal, text: text.trim(), at }]);
  };
  return (
    <View style={styles.wrap}>
      <SegmentedControl label={t('add.food.meal')} options={MEALS.map((m) => ({ value: m, label: t(`home.meal.${m}`) }))} value={meal} onChange={setMeal} testID="food-meal" />
      <TextField label={t('add.food.what')} value={text} onChangeText={(v) => { setText(v); req.clear(); }} placeholder={t('add.food.placeholder')} maxLength={LIMITS.food} error={req.error} testID="food-text" />
      {time.node}
      <Button full label={t('add.save')} onPress={save} testID="food-save" />
    </View>
  );
}

export function MedicinePanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const req = useRequired();
  const time = useTimeRow();
  const save = () => {
    if (!req.check(name)) return;
    const at = time.read();
    if (at !== undefined) onSave([{ table: 'supplement', name: name.trim(), dose: dose.trim() || undefined, at }]);
  };
  return (
    <View style={styles.wrap}>
      <TextField label={t('add.meds.name')} value={name} onChangeText={(v) => { setName(v); req.clear(); }} placeholder={t('add.meds.placeholder')} maxLength={LIMITS.supplementName} error={req.error} testID="meds-name" />
      <TextField label={t('add.meds.dose')} value={dose} onChangeText={setDose} placeholder={t('add.meds.dosePlaceholder')} maxLength={LIMITS.dose} />
      {time.node}
      <Button full label={t('add.save')} onPress={save} testID="meds-save" />
    </View>
  );
}

const KINDS: ActivityKind[] = ['walk', 'run', 'gym', 'other'];

export function ActivityPanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ActivityKind>('walk');
  const [minutes, setMinutes] = useState(30);
  const time = useTimeRow();
  const save = () => {
    const at = time.read();
    if (at !== undefined) onSave([{ table: 'activity', kind, minutes, at }]);
  };
  return (
    <View style={styles.wrap}>
      <SegmentedControl label={t('add.activity.kind')} options={KINDS.map((k) => ({ value: k, label: t(`home.activity.${k}`) }))} value={kind} onChange={setKind} />
      <Stepper label={t('add.activity.minutes')} value={minutes} onChange={setMinutes} step={5} min={5} max={600} format={(v) => t('add.activity.minutesValue', { minutes: v })} testID="activity-minutes" />
      {time.node}
      <Button full label={t('add.save')} onPress={save} testID="activity-save" />
    </View>
  );
}

export function SleepPanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [hours, setHours] = useState(7);
  const [mood, setMood] = useState<number | null>(null);
  const save = () => {
    const how = mood === null ? '' : ` ${t('add.sleep.woke', { mood: t(`home.mood.${MOODS[mood]}`).toLowerCase() })}`;
    onSave([{ table: 'note', text: `${t('add.sleep.note', { hours })}${how}`, at: null }]);
  };
  return (
    <View style={styles.wrap}>
      <Stepper label={t('add.sleep.hours')} value={hours} onChange={setHours} step={0.5} min={0} max={16} format={(v) => t('add.sleep.hoursValue', { hours: v })} testID="sleep-hours" />
      <View style={styles.chips}>
        {MOODS.map((m, i) => <Chip key={m} label={t(`home.mood.${m}`)} selected={mood === i} onPress={() => setMood(mood === i ? null : i)} />)}
      </View>
      <Button full label={t('add.save')} onPress={save} testID="sleep-save" />
    </View>
  );
}

export function NotePanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const req = useRequired();
  const save = () => { if (req.check(text)) onSave([{ table: 'note', text: text.trim(), at: null }]); };
  return (
    <View style={styles.wrap}>
      <TextField label={t('add.note.label')} value={text} onChangeText={(v) => { setText(v); req.clear(); }} placeholder={t('add.note.placeholder')} maxLength={LIMITS.note} multiline error={req.error} testID="note-text" />
      <Button full label={t('add.save')} onPress={save} testID="note-save" />
    </View>
  );
}

const DUES: TodoDue[] = ['today', 'tomorrow', 'week'];

export function TodoPanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<TodoDue>('today');
  const req = useRequired();
  const save = () => { if (req.check(title)) onSave([{ table: 'todo', title: title.trim(), due }]); };
  return (
    <View style={styles.wrap}>
      <TextField label={t('home.todoAdd')} value={title} onChangeText={(v) => { setTitle(v); req.clear(); }} placeholder={t('home.todoPlaceholder')} maxLength={LIMITS.todo} error={req.error} testID="todo-text" />
      <SegmentedControl label={t('add.todo.when')} options={DUES.map((d) => ({ value: d, label: t(`home.due.${d}`) }))} value={due} onChange={setDue} />
      <Button full label={t('add.save')} onPress={save} testID="todo-save" />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 16 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });

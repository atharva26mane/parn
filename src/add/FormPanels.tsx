// The small forms behind the + sheet's tiles. Each builds a save and hands it to the sheet, which saves it with a 5-second undo.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, KitText, MoodPicker, SegmentedControl, Stepper, TextField } from '../components/kit';
import { LIMITS, type ActivityKind, type Meal, type TodoDue } from '../db';
import { haptic } from '../lib/haptics';
import type { SaveOp } from '../home/cardSave';
import { mealFor } from '../home/cardSave';
import { useTimeRow } from './TimeRow';
import { dayKey } from '../lib/day';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { sleptMinutes, sleptParts } from '../logic/welcome';
import { cleanTime } from '../welcome/sleep';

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

/** Sleep as a real record on today's wake day: the sleep face (1 to 5), bedtime and wake time, like the morning welcome. */
export function SleepPanel({ onSave }: { onSave: Save }) {
  const { t } = useTranslation();
  const [quality, setQuality] = useState(3);
  const [bed, setBed] = useState(PLAN_DEFAULT_SLEEP);
  const [wake, setWake] = useState(PLAN_DEFAULT_WAKE);
  const [error, setError] = useState<string | undefined>();
  const b = cleanTime(bed);
  const w = cleanTime(wake);
  const slept = b && w && b !== w ? sleptParts(sleptMinutes(b, w)) : null;
  const save = () => {
    if (!b || !w) { setError(t('welcome.timeError')); haptic.warn(); return; }
    onSave([{ table: 'sleep', dayKey: dayKey(new Date()), bed: b, wake: w, quality, src: 'add' }]);
  };
  return (
    <View style={styles.wrap}>
      <MoodPicker value={quality} onChange={setQuality} labels={t('mood.labels', { returnObjects: true }) as string[]} label={t('mood.sleepAsk')} testID="sleep-quality" />
      <View style={styles.times}>
        <View style={styles.grow}><TextField label={t('welcome.bed')} value={bed} onChangeText={(v) => { setBed(v); setError(undefined); }} placeholder="23:00" keyboardType="numbers-and-punctuation" error={b ? undefined : error} testID="sleep-bed" /></View>
        <View style={styles.grow}><TextField label={t('welcome.wake')} value={wake} onChangeText={(v) => { setWake(v); setError(undefined); }} placeholder="07:00" keyboardType="numbers-and-punctuation" error={w ? undefined : error} testID="sleep-wake" /></View>
      </View>
      <View accessibilityLiveRegion="polite"><KitText tone="text2">{slept ? t('welcome.slept', { h: slept.h, m: slept.m }) : t('welcome.sleptUnknown')}</KitText></View>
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

const styles = StyleSheet.create({ wrap: { gap: 16 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, times: { flexDirection: 'row', gap: 12 }, grow: { flex: 1 } });

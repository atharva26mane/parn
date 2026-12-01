import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LIMITS, MEALS } from '../db/dailyLogs';
import { canEditRow } from '../db/dailyCore';
import { TODO_DUES } from '../db/todos';
import type { FoodLog, Meal, Note, SupplementLog, Todo, TodoDue } from '../db/types';
import { deleteEntry, saveEntryEdit, type EntryEdit } from '../lib/dailyActions';
import { offerUndo } from '../lib/undoBus';
import { useTheme } from '../theme';
import { ChoiceButton } from './ChoiceButton';
import { SaveButton } from './SaveButton';
import { TextField } from './TextField';
import { confirmDelete } from './confirmDelete';
import { logErrorText } from './logError';

export type Entry =
  | { kind: 'food'; row: FoodLog }
  | { kind: 'supplement'; row: SupplementLog }
  | { kind: 'note'; row: Note }
  | { kind: 'todo'; row: Todo };

type Props = { entry: Entry | null; userId: string; onClose: () => void; onChanged: () => void };

/** Edit or delete one food, supplement, note or to-do. Entries older than 30 days are read-only. */
export function EditEntrySheet(props: Props) {
  if (!props.entry) return null;
  return <Form key={props.entry.row.id} {...props} entry={props.entry} />;
}

function Form({ entry, userId, onClose, onChanged }: Omit<Props, 'entry'> & { entry: Entry }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const editable = canEditRow(entry.row);
  const [meal, setMeal] = useState<Meal>(entry.kind === 'food' ? entry.row.meal : 'breakfast');
  const [late, setLate] = useState(entry.kind === 'food' ? entry.row.late === 1 : false);
  const [text, setText] = useState(entry.kind === 'food' || entry.kind === 'note' ? entry.row.text : '');
  const [name, setName] = useState(entry.kind === 'supplement' ? entry.row.name : '');
  const [dose, setDose] = useState(entry.kind === 'supplement' ? (entry.row.dose ?? '') : '');
  const [title, setTitle] = useState(entry.kind === 'todo' ? entry.row.title : '');
  const [due, setDue] = useState<TodoDue>(entry.kind === 'todo' ? entry.row.due : 'today');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const id = entry.row.id;
    const edit: EntryEdit =
      entry.kind === 'food' ? { kind: 'food', id, meal, late, text }
      : entry.kind === 'supplement' ? { kind: 'supplement', id, name, dose }
      : entry.kind === 'note' ? { kind: 'note', id, text }
      : { kind: 'todo', id, title, due };
    try {
      await saveEntryEdit(userId, edit);
      onChanged();
      onClose();
    } catch (e) {
      setError(logErrorText(t, e));
    }
  }

  function remove() {
    confirmDelete(t, () => {
      void deleteEntry(userId, entry.kind, entry.row.id)
        .then((item) => { offerUndo(item); onChanged(); onClose(); })
        .catch(() => setError(t('log.errors.saveFailed')));
    });
  }

  const label = { color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' as const };
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.close')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{t(`entry.editTitle.${entry.kind}`)}</Text>
          {editable ? (
            <>
              {entry.kind === 'food' ? (
                <>
                  <Text style={label}>{t('food.mealLabel')}</Text>
                  {MEALS.map((m) => <ChoiceButton key={m} label={t(`food.meals.${m}`)} selected={meal === m} onPress={() => setMeal(m)} />)}
                  <ChoiceButton label={t('food.late')} selected={late} onPress={() => setLate((v) => !v)} />
                  <TextField label={t('food.textLabel')} value={text} onChangeText={(v) => { setText(v); setError(null); }} max={LIMITS.food} multiline />
                </>
              ) : null}
              {entry.kind === 'supplement' ? (
                <>
                  <TextField label={t('supplement.nameLabel')} value={name} onChangeText={(v) => { setName(v); setError(null); }} max={LIMITS.supplementName} />
                  <TextField label={t('supplement.doseLabel')} value={dose} onChangeText={(v) => { setDose(v); setError(null); }} max={LIMITS.dose} />
                </>
              ) : null}
              {entry.kind === 'note' ? <TextField label={t('note.label')} value={text} onChangeText={(v) => { setText(v); setError(null); }} max={LIMITS.note} multiline /> : null}
              {entry.kind === 'todo' ? (
                <>
                  <TextField label={t('todo.titleLabel')} value={title} onChangeText={(v) => { setTitle(v); setError(null); }} max={LIMITS.todo} />
                  <Text style={label}>{t('todo.whenLabel')}</Text>
                  {TODO_DUES.map((d) => <ChoiceButton key={d} label={t(`todo.due.${d}`)} selected={due === d} onPress={() => setDue(d)} />)}
                </>
              ) : null}
              {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
              <SaveButton label={t('water.save')} onPress={() => void save()} />
              <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel={t('water.delete')} style={[styles.button, { borderColor: theme.colors.warning }]}>
                <Text style={{ color: theme.colors.warning, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.delete')}</Text>
              </Pressable>
            </>
          ) : (
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('entry.readOnly')}</Text>
          )}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('water.close')} style={[styles.button, { borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.close')}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: { maxHeight: '92%' },
  content: { gap: 12, padding: 24 },
  button: { minHeight: 48, borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});

// The full to-do list, opened from "See all" on Home and from Next up's "To-do list", in Daily Log Next's groups:
// Overdue, Today, Tomorrow, This week, In 2 weeks, Later, then Done. Tick to finish, swipe right to edit, swipe left
// to delete (each can be undone for 5 seconds), and add a new one for today, tomorrow, this week, 2 weeks or this month.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addTodo, deleteEntry, editTodo, getDb, restoreEntry, setTodoDone, LIMITS, type TodoRow } from '../db';
import type { TodoDue } from '../db/types';
import { BottomSheet, Button, Chip, Divider, Icons, KitText, SwipeRow, TextField, Tick, useToast } from '../components/kit';
import { emitDayChanged } from '../lib/dayEvents';
import { haptic } from '../lib/haptics';
import { dayKey } from '../lib/day';
import { bucket } from '../logic/todoDue';

const DUES: TodoDue[] = ['today', 'tomorrow', 'week', '2weeks', 'month'];
const GROUPS = ['overdue', 'today', 'tomorrow', 'week', '2weeks', 'month', 'done'] as const;
type Group = (typeof GROUPS)[number];

/** The sheet's groups, in order, with the empty ones left out. */
export function todoGroups(todos: readonly TodoRow[], today: string): { key: Group; rows: TodoRow[] }[] {
  const of = (r: TodoRow): Group => (r.done ? 'done' : r.due_day_key < today ? 'overdue' : bucket(r.due_day_key, today));
  return GROUPS.map((key) => ({ key, rows: todos.filter((r) => of(r) === key) })).filter((g) => g.rows.length);
}

export function TodosSheet({ visible, onClose, userId, todos, editId }: { visible: boolean; onClose: () => void; userId: string; todos: TodoRow[]; editId?: string | null }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState('');
  const [due, setDue] = useState<TodoDue>('today');
  const [error, setError] = useState<string | undefined>();
  const [editing, setEditing] = useState<TodoRow | null>(null);

  // Opened from a swipe on Home: start on that to-do.
  useEffect(() => {
    if (!visible || !editId) return;
    const row = todos.find((x) => x.id === editId);
    if (row) void Promise.resolve().then(() => startEdit(row));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, editId]);

  function startEdit(row: TodoRow) {
    setEditing(row);
    setText(row.title);
    setDue(row.due);
    setError(undefined);
  }

  function close() {
    setEditing(null);
    setText('');
    setError(undefined);
    onClose();
  }

  async function toggle(row: TodoRow) {
    const db = await getDb();
    const done = !row.done;
    await setTodoDone(db, userId, row.id, done);
    emitDayChanged();
    if (done) toast({ message: t('home.todoDone', { title: row.title }), kind: 'success', actionLabel: t('home.undo'), onAction: () => void setTodoDone(db, userId, row.id, false).then(emitDayChanged) });
  }

  async function remove(row: TodoRow) {
    const db = await getDb();
    await deleteEntry(db, userId, 'todos', row.id);
    emitDayChanged();
    toast({ message: t('home.todoDeleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreEntry(db, userId, 'todos', row.id).then(emitDayChanged) });
  }

  async function save() {
    const title = text.trim();
    if (!title) {
      setError(t('home.todoEmptyError'));
      haptic.warn();
      return;
    }
    const db = await getDb();
    if (editing) {
      const before = { title: editing.title, due: editing.due };
      await editTodo(db, userId, editing.id, { title, due });
      const id = editing.id;
      setEditing(null);
      toast({ message: t('home.todoSaved'), kind: 'success', actionLabel: t('home.undo'), onAction: () => void editTodo(db, userId, id, before).then(emitDayChanged) });
    } else {
      await addTodo(db, userId, { title, due });
      if (due !== 'today') toast({ message: t(`home.todoAddedFor.${due}`), kind: 'success' });
    }
    setText('');
    setError(undefined);
    haptic.success();
    emitDayChanged();
  }

  return (
    <BottomSheet visible={visible} onClose={close} title={t('home.allTodos')} testID="home-todos-sheet">
      {todos.length === 0 ? <KitText tone="text2">{t('home.todoEmpty')}</KitText> : null}
      {todoGroups(todos, dayKey(new Date())).map((g) => (
        <View key={g.key} style={styles.group} testID={`todo-group-${g.key}`}>
          <KitText size="label" role="bodyBold" tone={g.key === 'overdue' ? 'bad' : 'text2'} header>{t(`home.todoGroup.${g.key}`)}</KitText>
          {g.rows.map((row, i) => (
            <View key={row.id}>
              {i ? <Divider /> : null}
              <SwipeRow label={row.title} onEdit={() => startEdit(row)} onDelete={() => void remove(row)}>
                <View style={styles.row}>
                  <Tick label={row.done ? t('home.markOpenHint', { title: row.title }) : t('home.markDoneHint', { title: row.title })} checked={!!row.done} onChange={() => void toggle(row)} />
                  <View style={styles.grow}>
                    <KitText tone={row.done ? 'text3' : 'text'} style={row.done ? styles.struck : null}>{row.title}</KitText>
                  </View>
                </View>
              </SwipeRow>
            </View>
          ))}
        </View>
      ))}
      <Divider />
      <TextField label={editing ? t('home.todoEdit') : t('home.todoAdd')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} placeholder={t('home.todoPlaceholder')} maxLength={LIMITS.todo} error={error} onSubmitEditing={() => void save()} testID="home-todo-input" />
      <View style={styles.dues}>
        {DUES.map((d) => (
          <Chip key={d} label={t(`home.due.${d}`)} selected={due === d} onPress={() => setDue(d)} />
        ))}
      </View>
      <View style={styles.addRow}>
        <Button variant="secondary" small label={editing ? t('home.todoSave') : t('home.todoAddButton')} icon={editing ? Icons.Check : Icons.Plus} onPress={() => void save()} testID="home-todo-add" />
        {editing ? <Button variant="ghost" small label={t('home.todoCancel')} onPress={() => { setEditing(null); setText(''); setError(undefined); }} /> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  group: { gap: 4, marginBottom: 12 },
  struck: { textDecorationLine: 'line-through' },
  dues: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
});

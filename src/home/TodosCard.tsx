// Today's to-dos on Home: tick to finish, swipe to delete (both can be undone for 5 seconds), add a new one.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addTodo, deleteEntry, getDb, restoreEntry, setTodoDone, LIMITS, type TodoRow } from '../db';
import type { TodoDue } from '../db/types';
import { Button, Card, Chip, Divider, Icons, KitText, SwipeRow, Tappable, TextField, useToast } from '../components/kit';
import { emitDayChanged } from '../lib/dayEvents';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme';

const DUES: TodoDue[] = ['today', 'tomorrow', 'week'];

export function TodosCard({ userId, todos }: { userId: string; todos: TodoRow[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, radius } = useTheme();
  const [text, setText] = useState('');
  const [due, setDue] = useState<TodoDue>('today');
  const [error, setError] = useState<string | undefined>();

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

  async function add() {
    const title = text.trim();
    if (!title) {
      setError(t('home.todoEmptyError'));
      haptic.warn();
      return;
    }
    const db = await getDb();
    await addTodo(db, userId, { title, due });
    setText('');
    setError(undefined);
    haptic.success();
    emitDayChanged();
    if (due !== 'today') toast({ message: t(`home.todoAddedFor.${due}`), kind: 'success' });
  }

  return (
    <Card title={t('home.todos')} testID="home-todos">
      {todos.length === 0 ? <KitText tone="text2">{t('home.todoEmpty')}</KitText> : null}
      {todos.map((row, i) => (
        <View key={row.id}>
          {i ? <Divider /> : null}
          <SwipeRow label={row.title} onDelete={() => void remove(row)}>
            <View style={styles.row}>
              <Tappable
                label={row.done ? t('home.markOpenHint', { title: row.title }) : t('home.markDoneHint', { title: row.title })}
                role="checkbox"
                state={{ checked: !!row.done }}
                onPress={() => void toggle(row)}
                hapticKind={row.done ? 'tap' : 'success'}
                pressedStyle={{ backgroundColor: colors.surface2 }}
                style={[styles.check, { borderRadius: radius.pill }]}
              >
                <View style={[styles.box, { borderRadius: radius.pill, borderColor: row.done ? colors.good : colors.text3, backgroundColor: row.done ? colors.good : 'transparent' }]}>
                  {row.done ? <Icons.Check size={16} color={colors.onAccent} /> : null}
                </View>
              </Tappable>
              <View style={styles.grow}>
                <KitText tone={row.done ? 'text3' : 'text'} style={row.done ? styles.struck : null}>{row.title}</KitText>
                {row.carried ? <KitText size="caption" tone="warn">{t('home.late.earlierDay')}</KitText> : null}
              </View>
            </View>
          </SwipeRow>
        </View>
      ))}
      <Divider />
      <TextField label={t('home.todoAdd')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} placeholder={t('home.todoPlaceholder')} maxLength={LIMITS.todo} error={error} onSubmitEditing={() => void add()} testID="home-todo-input" />
      <View style={styles.dues}>
        {DUES.map((d) => (
          <Chip key={d} label={t(`home.due.${d}`)} selected={due === d} onPress={() => setDue(d)} />
        ))}
      </View>
      <View style={styles.addRow}>
        <Button variant="secondary" small label={t('home.todoAddButton')} icon={Icons.Plus} onPress={() => void add()} testID="home-todo-add" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  check: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  dues: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  addRow: { alignItems: 'flex-start', marginTop: 12 },
});

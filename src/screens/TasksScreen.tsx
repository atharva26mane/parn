import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../db/expoDb';
import { listTodoOverview, type TodoOverview } from '../db/todos';
import type { Todo } from '../db/types';
import { EditEntrySheet, type Entry } from '../components/EditEntrySheet';
import { TodoRow } from '../components/TodoRow';
import { confirmDelete } from '../components/confirmDelete';
import { deleteEntry, tickTodo } from '../lib/dailyActions';
import { onDataChanged } from '../lib/dataEvents';
import { offerUndo } from '../lib/undoBus';
import { useTodayKey } from '../lib/useTodayKey';
import { useTheme } from '../theme';

type Props = { userId: string; onAdd: () => void };
const EMPTY: TodoOverview = { today: [], tomorrow: [], week: [], done: [] };

/** Today, Tomorrow, This week and Done (last 7 days). Tick, long-press to delete (with confirm and 5-second undo). */
export function TasksScreen({ userId, onAdd }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [data, setData] = useState<TodoOverview>(EMPTY);
  const [entry, setEntry] = useState<Entry | null>(null);

  const load = useCallback(async () => setData(await listTodoOverview(await getDb(), userId, todayKey)), [userId, todayKey]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => onDataChanged(() => void load()), [load]);

  const toggle = (todo: Todo) => { void tickTodo(userId, todo.id, todo.done !== 1); };
  const remove = (todo: Todo) => confirmDelete(t, () => { void deleteEntry(userId, 'todo', todo.id).then(offerUndo).catch(() => undefined); });
  const open = (todo: Todo) => setEntry({ kind: 'todo', row: todo });

  const sections: { key: string; title: string; rows: { todo: Todo; carried: 'yesterday' | 'lastWeek' | 'earlier' | null }[] }[] = [
    { key: 'today', title: t('todo.due.today'), rows: data.today },
    { key: 'tomorrow', title: t('todo.due.tomorrow'), rows: data.tomorrow },
    { key: 'week', title: t('todo.due.week'), rows: data.week },
    { key: 'done', title: t('tasks.done'), rows: data.done.map((todo) => ({ todo, carried: null })) },
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), flex: 1 }}>{t('tasks.title')}</Text>
        <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={t('tasks.add')} style={[styles.add, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 48) }]}>
          <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('tasks.add')}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {sections.map((s) => (
          <View key={s.key} style={styles.section}>
            <Text accessibilityRole="header" style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' }}>{s.title}</Text>
            <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
              {s.rows.length === 0 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('tasks.empty')}</Text> : s.rows.map((r) => <TodoRow key={r.todo.id} todo={r.todo} carried={r.carried} onToggle={toggle} onOpen={open} onLongPress={remove} />)}
            </View>
          </View>
        ))}
      </ScrollView>
      <EditEntrySheet entry={entry} userId={userId} onClose={() => setEntry(null)} onChanged={() => void load()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  add: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  list: { gap: 16, paddingBottom: 32 },
  section: { gap: 6 },
  card: { borderWidth: 1, padding: 12, gap: 4 },
});

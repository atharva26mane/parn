import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TodoCarry } from '../db/todos';
import type { Todo } from '../db/types';
import { useTheme } from '../theme';

type Props = { todo: Todo; carried: TodoCarry | null; onToggle: (todo: Todo) => void; onOpen: (todo: Todo) => void; onLongPress: (todo: Todo) => void };

/** Tick box (a tick mark and text, never colour alone), the title, and a small "from yesterday" label when it moved up. */
export function TodoRow({ todo, carried, onToggle, onOpen, onLongPress }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const done = todo.done === 1;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onToggle(todo)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={t(done ? 'todo.untick' : 'todo.tick', { title: todo.title })}
        style={[styles.box, { borderColor: theme.colors.primary, borderRadius: theme.radius.sm, backgroundColor: done ? theme.colors.primary : 'transparent' }]}
      >
        <Text style={{ color: done ? theme.colors.onPrimary : theme.colors.primary, fontSize: theme.font('body'), fontWeight: '800' }}>{done ? '\u2713' : ''}</Text>
      </Pressable>
      <Pressable
        onPress={() => onOpen(todo)}
        onLongPress={() => onLongPress(todo)}
        accessibilityRole="button"
        accessibilityLabel={`${todo.title}${carried ? `. ${t(`todo.carried.${carried}`)}` : ''}`}
        accessibilityHint={t('todo.rowHint')}
        style={styles.text}
      >
        <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), textDecorationLine: done ? 'line-through' : 'none' }}>{todo.title}</Text>
        {carried ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t(`todo.carried.${carried}`)}</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  box: { width: 44, height: 44, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minHeight: 44, justifyContent: 'center', paddingVertical: 4 },
});

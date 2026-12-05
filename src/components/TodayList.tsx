import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { useTheme } from '../theme';

export type TodoRow = { id: string; title: string; time?: string; done: boolean; carried?: boolean };
type Props = { todos: TodoRow[]; onSeeAll: () => void; onToggle?: (id: string, done: boolean) => void };

/** Top 3 to-dos. The to-do data arrives with task 11; until then Home passes an empty list. */
export function TodayList({ todos, onSeeAll, onToggle }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const rows = todos.slice(0, 3);
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', flex: 1 }}>{t('home.today')}</Text>
        <Button variant="text" label={t('home.seeAll')} onPress={onSeeAll} />
      </View>
      <Card>
        {rows.length === 0 ? <Text style={{ color: colors.muted, fontSize: font('body') }}>{t('home.noTodos')}</Text> : rows.map((r) => (
          <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: r.done }} accessibilityLabel={`${t(r.done ? 'todo.untick' : 'todo.tick', { title: r.title })}${r.time ? `, ${r.time}` : ''}`} onPress={() => onToggle?.(r.id, !r.done)} style={styles.row}>
            <Text style={{ color: r.done ? colors.success : colors.muted, fontSize: font('title') }}>{r.done ? '✓' : '○'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: font('body'), textDecorationLine: r.done ? 'line-through' : 'none' }}>{r.title}</Text>
              {r.carried ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t('todo.carried')}</Text> : null}
            </View>
            {r.time ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{r.time}</Text> : null}
          </Pressable>
        ))}
      </Card>
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { gap: 8 }, head: { flexDirection: 'row', alignItems: 'center' }, row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 } });

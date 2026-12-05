import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Checkbox } from './ui/Checkbox';
import { useTheme } from '../theme';

export type TodoRow = { id: string; title: string; time?: string; done: boolean; carried?: boolean };
type Props = { todos: TodoRow[]; onSeeAll: () => void; onToggle?: (id: string, done: boolean) => void };

/** Top 3 to-dos. The to-do data arrives with task 11; until then Home passes an empty list. */
export function TodayList({ todos, onSeeAll, onToggle }: Props) {
  const { t } = useTranslation();
  const { colors, font, radius } = useTheme();
  const rows = todos.slice(0, 3);
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', flex: 1 }}>{t('home.today')}</Text>
        <Button variant="text" label={t('home.seeAll')} onPress={onSeeAll} />
      </View>
      <View style={styles.list}>
        {rows.length === 0 ? <Card><Text style={{ color: colors.muted, fontSize: font('body') }}>{t('home.noTodos')}</Text></Card> : rows.map((r) => (
          <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: r.done }} accessibilityLabel={`${t(r.done ? 'todo.untick' : 'todo.tick', { title: r.title })}${r.time ? `, ${r.time}` : ''}`} onPress={() => onToggle?.(r.id, !r.done)} style={[styles.row, { backgroundColor: r.done ? colors.background : colors.surface, borderColor: colors.border, borderRadius: radius.md }]}>
            <Checkbox checked={r.done} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: font('body'), fontWeight: '600', textDecorationLine: r.done ? 'line-through' : 'none', color: r.done ? colors.muted : colors.text }}>{r.title}</Text>
              {r.carried ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t('todo.carried')}</Text> : null}
            </View>
            {r.time ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{r.time}</Text> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { gap: 8 }, list: { gap: 8 }, head: { flexDirection: 'row', alignItems: 'center' }, row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10 } });

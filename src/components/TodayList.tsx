import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { useTheme } from '../theme';

export type TodoRow = { id: string; title: string; time?: string; done: boolean };
type Props = { todos: TodoRow[]; onSeeAll: () => void };

/** Top 3 to-dos. The to-do data arrives with task 11; until then Home passes an empty list. */
export function TodayList({ todos, onSeeAll }: Props) {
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
          <View key={r.id} accessible accessibilityLabel={`${r.title}${r.time ? `, ${r.time}` : ''}${r.done ? `, ${t('home.todoDone')}` : ''}`} style={styles.row}>
            <Text style={{ color: r.done ? colors.success : colors.muted, fontSize: font('title') }}>{r.done ? '✓' : '○'}</Text>
            <Text style={{ color: colors.text, fontSize: font('body'), flex: 1, textDecorationLine: r.done ? 'line-through' : 'none' }}>{r.title}</Text>
            {r.time ? <Text style={{ color: colors.muted, fontSize: font('caption') }}>{r.time}</Text> : null}
          </View>
        ))}
      </Card>
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { gap: 8 }, head: { flexDirection: 'row', alignItems: 'center' }, row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 } });

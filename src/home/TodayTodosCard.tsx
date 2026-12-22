// Today's to-dos on Home, from Daily Log Next (HomeNext TodayTodos): a heading with See all, then up to six open
// to-dos (late ones in red) and two done today. Tick to finish, swipe right to edit, swipe left to delete.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, KitText, SwipeRow, Tick } from '../components/kit';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { todoClock, type TodayTodos } from './todayTodos';

type Props = { view: TodayTodos | null; onTick: (id: string, done: boolean) => void; onEdit: (id: string) => void; onDelete: (id: string) => void; onSeeAll: () => void };

export function TodayTodosCard({ view, onTick, onEdit, onDelete, onSeeAll }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!view) return null;
  return (
    <View style={styles.section} testID="home-todos">
      <View style={styles.head}>
        <KitText size="subhead" role="bodyBold" header style={styles.grow}>{t('home.todayTodos')}</KitText>
        <Button variant="ghost" label={view.more > 0 ? t('home.seeAllCount', { count: view.total }) : t('home.seeAll')} onPress={onSeeAll} testID="home-todos-all" />
      </View>
      {/* Daily Log Next's .ds-swipe-list: rows sit edge to edge on one surface, with a line between them that starts after the tick. */}
      <Card style={styles.list}>
        {view.rows.map((r, i) => {
          const sub = r.sub === 'wasDue' && r.at !== null ? t('home.todoSub.wasDue', { time: todoClock(r.at) }) : t(`home.todoSub.${r.sub}`);
          return (
            <View key={r.id}>
              {i ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
              <SwipeRow label={r.title} onEdit={() => onEdit(r.id)} onDelete={() => onDelete(r.id)}>
                <View style={styles.row}>
                  <Tick label={r.done ? t('home.markOpenHint', { title: r.title }) : t('home.markDoneHint', { title: r.title })} checked={r.done} onChange={() => onTick(r.id, !r.done)} testID={`home-todo-tick-${r.id}`} />
                  <View style={styles.grow}>
                    {/* DLN .ds-row-title bold 16, .ds-row-sub 14 in text-2 (a late one red and semibold). */}
                    <KitText role="bodyBold" tone={r.done ? 'text3' : 'text'} style={r.done ? styles.struck : null}>{r.title}</KitText>
                    <KitText size="label" role={r.late ? 'bodySemi' : 'body'} tone={r.late ? 'bad' : 'text2'}>{sub}</KitText>
                  </View>
                  {r.at !== null ? <KitText size="label" tone="text3" tabular>{todoClock(r.at)}</KitText> : null}
                </View>
              </SwipeRow>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 4 },
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.swipeMin, paddingVertical: 8, paddingHorizontal: 16 },
  line: { height: size.line, marginLeft: 16 + 44 + 12 },
  grow: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
});

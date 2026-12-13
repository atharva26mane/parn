// Today's to-dos on Home, from Daily Log Next (HomeNext TodayTodos): a heading with See all, then up to six open
// to-dos (late ones in red) and two done today. Tick to finish, swipe right to edit, swipe left to delete.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Divider, KitText, SwipeRow, Tick } from '../components/kit';
import { formatTime } from '../lib/water';
import { minutesToDate } from './model';
import type { TodayTodos } from './todayTodos';

type Props = { view: TodayTodos | null; now: Date; onTick: (id: string, done: boolean) => void; onEdit: (id: string) => void; onDelete: (id: string) => void; onSeeAll: () => void };

export function TodayTodosCard({ view, now, onTick, onEdit, onDelete, onSeeAll }: Props) {
  const { t } = useTranslation();
  if (!view) return null;
  return (
    <View style={styles.section} testID="home-todos">
      <View style={styles.head}>
        <KitText size="subhead" role="bodyBold" header style={styles.grow}>{t('home.todayTodos')}</KitText>
        <Button variant="ghost" small label={view.more > 0 ? t('home.seeAllCount', { count: view.total }) : t('home.seeAll')} onPress={onSeeAll} testID="home-todos-all" />
      </View>
      <Card>
        {view.rows.map((r, i) => {
          const sub = r.sub === 'wasDue' && r.at !== null ? t('home.todoSub.wasDue', { time: formatTime(minutesToDate(r.at, now)) }) : t(`home.todoSub.${r.sub}`);
          return (
            <View key={r.id}>
              {i ? <Divider /> : null}
              <SwipeRow label={r.title} onEdit={() => onEdit(r.id)} onDelete={() => onDelete(r.id)}>
                <View style={styles.row}>
                  <Tick label={r.done ? t('home.markOpenHint', { title: r.title }) : t('home.markDoneHint', { title: r.title })} checked={r.done} onChange={() => onTick(r.id, !r.done)} testID={`home-todo-tick-${r.id}`} />
                  <View style={styles.grow}>
                    <KitText role="bodySemi" tone={r.done ? 'text3' : 'text'} style={r.done ? styles.struck : null}>{r.title}</KitText>
                    <KitText size="caption" tone={r.late ? 'bad' : 'text3'}>{sub}</KitText>
                  </View>
                  {r.at !== null ? <KitText size="label" tone="text3" tabular>{formatTime(minutesToDate(r.at, now))}</KitText> : null}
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
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  grow: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
});

// Next up on Home, from Daily Log Next (HomeNext NextUp, lib/home/p2 nextCardP2): what to do next, one filled
// button and one quiet one. Late to-dos show in Today's to-dos.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Card, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme';
import { nowDayMinutes } from '../logic/checkinSlots';
import { sipsText, urineWhy } from '../water/words';
import { glassWord, minutesToDate, untilParts, type HomeItem, type HomeModel } from './model';
import { mealWhen } from '../add/describe';
import type { MealReason } from '../reminders/mealLink';

type Props = {
  model: HomeModel;
  now: Date;
  onLog: (ml: number) => void;
  onDone: (todoId: string) => void;
  onOpenWater: () => void;
};

/** "After lunch · moved to 13:52" when a logged meal moved it, otherwise "20 min after lunch". */
export function mealLine(t: TFunction, why: MealReason): string {
  if (why.moved && why.at) return t(`reminders.meal.moved.${why.side}`, { meal: t(`reminders.meal.meals.${why.meal}`), time: formatTime(why.at) });
  return mealWhen(t, why);
}

function what(t: TFunction, x: HomeItem, now: Date): string {
  if (x.kind === 'water') return t('home.drink', { ml: x.ml });
  if (x.kind === 'bottle') return t('waterScreen.bottle.toMark', { mark: x.mark, time: formatTime(minutesToDate(x.at, now)) });
  return x.text;
}

/** The line under the title (Daily Log Next nextCardP2 sub). */
function sub(t: TFunction, x: HomeItem): string {
  if (x.kind === 'water') {
    if (x.src === 'first') return t('home.firstGlass');
    if (x.src === 'glass') return t('home.aGlass');
    const w = glassWord(x.ml);
    return w ? t(`home.glassWords.${w}`) : t('home.fromPlan');
  }
  if (x.kind === 'bottle') return `${t('home.kind.bottle')}, ${sipsText(t, x.ml)}`;
  if (x.kind === 'todo') return t('home.kind.todo');
  return x.why ? mealLine(t, x.why) : t('home.kind.reminder');
}

/** Next up: what to do next, one filled button and one quiet one. "All set" when nothing is left today. */
export function NextUpCard({ model, now, onLog, onDone, onOpenWater, onOpenTodos, onOpenReminders }: Pick<Props, 'model' | 'now' | 'onLog' | 'onDone' | 'onOpenWater'> & { onOpenTodos: () => void; onOpenReminders: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const x = model.next;
  if (!x) {
    return (
      <Card title={t('home.nextUp')} testID="home-next">
        <View style={styles.main}>
          <View style={[styles.badge, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}><Icons.CheckCircle color={colors.good} /></View>
          <View style={styles.grow}>
            <KitText size="title" role="display" header>{t('home.allSet')}</KitText>
            <KitText size="label" tone="text2">{t('home.allSetText')}</KitText>
          </View>
        </View>
      </Card>
    );
  }
  const due = (x.kind === 'water' || x.kind === 'bottle') && x.due;
  const until = x.at === null ? null : untilParts(x.at, nowDayMinutes(now));
  const when = due ? t('home.dueNow') : x.at === null || !until ? t('home.anyTime') : `${formatTime(minutesToDate(x.at, now))}, ${t(`home.until.${until.key}`, { h: until.h, m: until.m })}`;
  const Ic = x.kind === 'todo' ? Icons.ListChecks : x.kind === 'reminder' ? Icons.Bell : Icons.Drop;
  const tint = x.kind === 'todo' ? colors.accent : x.kind === 'reminder' ? colors.catMeds : colors.catWater;
  return (
    <Card title={t('home.nextUp')} right={<KitText size="label" tone="text2" tabular>{when}</KitText>} testID="home-next">
      <View style={styles.main}>
        <View style={[styles.badge, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}><Ic color={tint} /></View>
        <View style={styles.grow}>
          <KitText size="title" role="display" header>{what(t, x, now)}</KitText>
          <KitText size="label" tone="text2">{sub(t, x)}</KitText>
          {x.kind === 'water' && x.why ? <KitText size="caption" tone="text3">{urineWhy(t, x.why)}</KitText> : null}
        </View>
      </View>
      <View style={styles.acts}>
        {x.kind === 'water' || x.kind === 'bottle' ? (
          <>
            <Button label={t('home.drankIt')} hint={t('home.logMl', { ml: x.ml })} icon={Icons.Drop} onPress={() => onLog(x.ml)} testID="home-next-drank" />
            <Button variant="ghost" label={x.kind === 'bottle' ? t('home.bottlePlan') : t('home.waterPlan')} onPress={onOpenWater} testID="home-next-water" />
          </>
        ) : x.kind === 'todo' ? (
          <>
            <Button label={t('home.markDone')} hint={t('home.markDoneHint', { title: x.text })} icon={Icons.Check} onPress={() => onDone(x.id)} testID="home-next-done" />
            <Button variant="ghost" label={t('home.todoList')} onPress={onOpenTodos} testID="home-next-todos" />
          </>
        ) : (
          <Button variant="ghost" label={t('home.reminders')} onPress={onOpenReminders} testID="home-next-reminders" />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});

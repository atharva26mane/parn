// The top of Home: to-dos that are late, the one next thing to do, and the rest of today.
// Daily Log's Home (home-next) in the kit's look.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Alert, Button, Card, Divider, Icons, KitText, Tappable } from '../components/kit';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme';
import { nowDayMinutes } from '../logic/checkinSlots';
import { sipsText, urineWhy } from '../water/words';
import { minutesToDate, untilParts, type HomeItem, type HomeModel } from './model';
import { mealWhen } from '../add/describe';
import type { MealReason } from '../reminders/mealLink';

type Props = {
  model: HomeModel;
  now: Date;
  onLog: (ml: number) => void;
  onDone: (todoId: string) => void;
  onOpenWater: () => void;
  onSeeDay: () => void;
};

export function LateTodos({ model, now, onDone }: Pick<Props, 'model' | 'now' | 'onDone'>) {
  const { t } = useTranslation();
  if (!model.late.length) return null;
  return (
    <View style={styles.stack}>
      {model.late.map((x) => (
        <Alert
          key={x.id}
          tone="warn"
          icon={Icons.Warning}
          title={x.text}
          text={x.why === 'earlierDay' ? t('home.late.earlierDay') : t('home.late.wasDue', { time: formatTime(minutesToDate(x.at ?? 0, now)) })}
          actions={<Button small variant="outline" label={t('home.done')} hint={t('home.markDoneHint', { title: x.text })} icon={Icons.Check} onPress={() => onDone(x.id)} />}
        />
      ))}
    </View>
  );
}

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

export function NextUpCard({ model, now, onLog, onDone, onOpenWater }: Omit<Props, 'onSeeDay'>) {
  const { t } = useTranslation();
  const x = model.next;
  if (!x) {
    return (
      <Card title={t('home.nextUp')} testID="home-next">
        <KitText size="title" role="display" header>{t('home.allSet')}</KitText>
        <KitText tone="text2">{t('home.allSetText')}</KitText>
      </Card>
    );
  }
  const due = (x.kind === 'water' || x.kind === 'bottle') && x.due;
  const until = x.at === null ? null : untilParts(x.at, nowDayMinutes(now));
  const timeText = due ? t('home.dueNow') : x.at === null ? t('home.anyTime') : formatTime(minutesToDate(x.at, now));
  return (
    <Card title={t('home.nextUp')} testID="home-next">
      <View style={styles.when}>
        <KitText size="subhead" role="bodyBold" tabular>{timeText}</KitText>
        {until && !due && until.key !== 'now' ? <KitText size="label" tone="text2">{t(`home.until.${until.key}`, { h: until.h, m: until.m })}</KitText> : null}
      </View>
      <KitText size="title" role="display" header>{what(t, x, now)}</KitText>
      <KitText tone="text2">{x.kind === 'bottle' ? `${t('home.kind.bottle')}, ${sipsText(t, x.ml)}` : x.kind === 'reminder' && x.why ? mealLine(t, x.why) : t(`home.kind.${x.kind}`)}</KitText>
      {x.kind === 'water' && x.why ? <KitText size="caption" tone="text3">{urineWhy(t, x.why)}</KitText> : null}
      <View style={styles.acts}>
        {x.kind === 'water' || x.kind === 'bottle' ? (
          <>
            <Button label={t('home.logMl', { ml: x.ml })} icon={Icons.Drop} onPress={() => onLog(x.ml)} />
            <Button variant="ghost" label={x.kind === 'bottle' ? t('home.openBottle') : t('home.waterPlan')} onPress={onOpenWater} />
          </>
        ) : x.kind === 'todo' ? (
          <Button label={t('home.markDone')} hint={t('home.markDoneHint', { title: x.text })} icon={Icons.Check} onPress={() => onDone(x.id)} />
        ) : null}
      </View>
    </Card>
  );
}

export function LaterCard({ model, now, onDone, onSeeDay }: Pick<Props, 'model' | 'now' | 'onDone' | 'onSeeDay'>) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (!model.later.length) return null;
  return (
    <Card title={t('home.laterToday')} testID="home-later">
      {model.later.map((x, i) => {
        const time = x.at === null ? t('home.anyTime') : formatTime(minutesToDate(x.at, now));
        const Ic = x.kind === 'water' || x.kind === 'bottle' ? Icons.Drop : x.kind === 'reminder' ? Icons.Bell : null;
        return (
          <View key={x.key}>
            {i ? <Divider /> : null}
            <View style={styles.row}>
              <KitText size="label" role="bodyBold" tone="text2" tabular style={styles.time}>{time}</KitText>
              <View style={styles.grow}>
                <KitText>{what(t, x, now)}</KitText>
                <KitText size="caption" tone="text2">{x.kind === 'reminder' && x.why ? mealLine(t, x.why) : t(`home.kindShort.${x.kind}`)}</KitText>
              </View>
              {x.kind === 'todo' ? (
                <Tappable label={t('home.markDoneHint', { title: x.text })} onPress={() => onDone(x.id)} hapticKind="success" pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.check, { borderRadius: radius.pill }]}>
                  <View style={[styles.box, { borderColor: colors.text3, borderRadius: radius.pill }]} />
                </Tappable>
              ) : Ic ? (
                <View style={styles.check}><Ic color={colors.text2} /></View>
              ) : null}
            </View>
          </View>
        );
      })}
      {model.hidden > 0 ? (
        <View style={styles.more}>
          <Button small variant="ghost" label={t('home.more', { count: model.hidden })} onPress={onSeeDay} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  when: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  time: { width: 56 },
  grow: { flex: 1 },
  check: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: 24, height: 24, borderWidth: 2 },
  more: { alignItems: 'flex-start', marginTop: 8 },
});

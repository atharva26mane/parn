// Next up on Home, from Daily Log Next (HomeNext NextUp, lib/home/p2 nextCardP2): what to do next, one filled
// button and one quiet one. Late to-dos show in Today's to-dos.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Card, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme';
import { motion, useMotionEnabled, usePopAnim } from '../theme/motion';
import { nowDayMinutes } from '../logic/checkinSlots';
import { STEP_MAX_ML } from '../logic/bottle';
import { urineWhy } from '../water/words';
import { BottleSheet } from '../water/BottleSheet';
import type { BottleData } from '../water/bottleStore';
import { todoClock } from './todayTodos';
import { glassWord, minutesToDate, untilParts, type BottleInfo, type HomeItem, type HomeModel } from './model';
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

/** A moment as DLN's Home writes it, 12-hour and lower case ("11:30 am"), like Today's to-dos. */
const clockAt = (ms: number) => {
  const d = new Date(ms);
  return todoClock(d.getHours() * 60 + d.getMinutes());
};

function what(t: TFunction, x: HomeItem, now: Date): string {
  if (x.kind === 'water') return t('home.drink', { ml: x.ml });
  if (x.kind === 'bottle') {
    const at = x.info?.stepAt ?? minutesToDate(x.at, now).getTime();
    // DLN bottleStepText: a catch-up step has no mark, so it says how much and by when.
    if (x.info?.catchUp) return at <= now.getTime() + 60_000 ? t('home.bottleNext.now', { ml: x.ml }) : t('home.bottleNext.by', { ml: x.ml, time: clockAt(at) });
    return t('waterScreen.bottle.toMark', { mark: x.mark, time: clockAt(at) });
  }
  return x.text;
}

/** DLN bottleStepSub: "250 ml from your 1000 ml bottle", or the catch-up line with the new finish. */
export function bottleSub(t: TFunction, b: BottleInfo, ml: number): string {
  const tail = b.short ? t('home.bottleSub.short', { time: clockAt(b.endAt), ml: b.short }) : '';
  if (b.catchUp) {
    const head = t('home.bottleSub.catchUp', { left: b.left, max: STEP_MAX_ML, gap: b.gap });
    if (b.short) return `${head} ${tail}`;
    if (b.newBy) return `${head} ${t('home.bottleSub.newFinish', { time: clockAt(b.newBy) })}`;
    return `${head} ${t('home.bottleSub.doneBy', { time: clockAt(b.endAt) })}`;
  }
  const head = t('home.bottleSub.plan', { ml, size: b.size });
  return tail ? `${head}. ${tail}` : head;
}

/** The line under the title (Daily Log Next nextCardP2 sub). */
function sub(t: TFunction, x: HomeItem): string {
  if (x.kind === 'water') {
    if (x.src === 'first') return t('home.firstGlass');
    if (x.src === 'glass') return t('home.aGlass');
    const w = glassWord(x.ml);
    return w ? t(`home.glassWords.${w}`) : t('home.fromPlan');
  }
  if (x.kind === 'bottle') return x.info ? bottleSub(t, x.info, x.ml) : t('home.kind.bottle');
  if (x.kind === 'todo') return t('home.kind.todo');
  return x.why ? mealLine(t, x.why) : t('home.kind.reminder');
}

/** How long Next up keeps the finished to-do while it slides away, before showing what is next (DLN 700 ms). */
export const DONE_HOLD_MS = 700;

/** Next up: what to do next, one filled button and one quiet one. "All set" when nothing is left today. */
export function NextUpCard({ model, now, onLog, onDone, onOpenWater, onOpenTodos, onOpenReminders, bottle, day }: Pick<Props, 'model' | 'now' | 'onLog' | 'onDone' | 'onOpenWater'> & { onOpenTodos: () => void; onOpenReminders: () => void; bottle?: BottleData; day?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  // A finished to-do stays on the card while it slides away (opacity 0, 14 px right, scale 0.98 over 220 ms), then the card comes back.
  const [held, setHeld] = useState<HomeItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const out = useSharedValue(0);
  const outStyle = useAnimatedStyle(() => {
    const v = out.get();
    return { opacity: 1 - v, transform: [{ translateX: 14 * v }, { scale: 1 - 0.02 * v }] };
  });
  const slide = (to: number) => out.set(animate ? withTiming(to, { duration: motion.base }) : to);
  const main = usePopAnim('hxPop');
  const done = usePopAnim('pop');
  const [step, setStep] = useState<number | null>(null);
  const x = held ?? model.next;

  const markDone = (id: string) => {
    done.play();
    setHeld(model.next);
    slide(1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setHeld(null);
      slide(0);
    }, DONE_HOLD_MS);
    onDone(id);
  };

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
  const when = due ? t('home.dueNow') : x.at === null || !until ? t('home.anyTime') : `${todoClock(x.at)}, ${t(`home.until.${until.key}`, { h: until.h, m: until.m })}`;
  const Ic = x.kind === 'todo' ? Icons.ListChecks : x.kind === 'reminder' ? Icons.Bell : Icons.Drop;
  const tint = x.kind === 'todo' ? colors.accent : x.kind === 'reminder' ? colors.catMeds : colors.catWater;
  const isBottle = x.kind === 'bottle';
  return (
    <Animated.View style={outStyle} pointerEvents={held ? 'none' : 'auto'}>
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
              <Animated.View style={main.style}>
                <Button
                  label={t('home.drankIt')}
                  hint={isBottle ? t('waterScreen.bottle.holdHint', { ml: x.ml }) : t('home.logMl', { ml: x.ml })}
                  icon={Icons.Drop}
                  onPress={() => { main.play(); onLog(x.ml); }}
                  onLongPress={isBottle && bottle ? () => setStep(x.ml) : undefined}
                  testID="home-next-drank"
                />
              </Animated.View>
              <Button variant="ghost" label={isBottle ? t('home.bottlePlan') : t('home.waterPlan')} onPress={onOpenWater} testID="home-next-water" />
            </>
          ) : x.kind === 'todo' ? (
            <>
              <Animated.View style={done.style}>
                <Button label={t('home.markDone')} hint={t('home.markDoneHint', { title: x.text })} icon={Icons.Check} onPress={() => markDone(x.id)} testID="home-next-done" />
              </Animated.View>
              <Button variant="ghost" label={t('home.todoList')} onPress={onOpenTodos} testID="home-next-todos" />
            </>
          ) : (
            <Button variant="ghost" label={t('home.reminders')} onPress={onOpenReminders} testID="home-next-reminders" />
          )}
        </View>
      </Card>
      {bottle ? (
        <BottleSheet
          mode={step != null ? 'step' : null}
          bottle={bottle}
          day={day ?? ''}
          stepMl={step ?? 100}
          onLogStep={(ml) => { setStep(null); main.play(); onLog(ml); }}
          onClose={() => setStep(null)}
          onSaveSize={() => setStep(null)}
          onLog={() => setStep(null)}
          onChangeSize={() => setStep(null)}
          onDrop={() => setStep(null)}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});

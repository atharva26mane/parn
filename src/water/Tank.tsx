import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Chip, KitText } from '../components/kit';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { fillLevel, pourCommits, pourMl, pourTicked, POUR_HOLD_MS } from './pour';
import { hms, minClock, sinceLast, type Ghost } from './tankText';
import { Crab } from './Crab';

export const QUICK_ML = [100, 200, 250, 500] as const;

type Props = {
  total: number;
  goal: number;
  onLog: (ml: number, how: 'pour' | 'quick') => void;
  /** Today's drinks, for "Since last water". Left out on a past day. */
  since?: readonly { at: Date }[];
  /** The race against your best day of the last 30. */
  ghost?: Ghost | null;
  /** The crab pal at the top right. Left out on a past day. */
  crab?: Omit<ComponentProps<typeof Crab>, 'total' | 'goal'>;
};

/**
 * Daily Log Next's water card: today's total over water that fills toward the goal, what is left, the time since
 * the last drink, the race against your best day, and the four quick amounts. Hold the card, then drag up to pour
 * (a tick every 50 ml, let go to log), or tap a quick amount.
 */
export function Tank({ total, goal, onLog, since, ghost, crab }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const moving = useMotionEnabled();
  const [height, setHeight] = useState(0);
  const [pour, setPour] = useState<number | null>(null);
  const poured = useSharedValue(0);
  const level = useSharedValue(fillLevel(total, 0, goal));
  const target = fillLevel(total, pour ?? 0, goal);

  useEffect(() => {
    level.set(moving ? withTiming(target, { duration: pour == null ? motion.slow : motion.fast, easing: motion.ease }) : target);
  }, [level, moving, pour, target]);
  const fill = useAnimatedStyle(() => ({ height: `${level.get() * 100}%` }));

  const begin = () => { poured.set(0); setPour(0); haptic.press(); };
  const move = (up: number) => {
    const ml = pourMl(up, height);
    if (pourTicked(poured.get(), ml)) haptic.tick();
    poured.set(ml);
    setPour(ml);
  };
  const finish = (commit: boolean) => {
    const ml = poured.get();
    poured.set(0);
    setPour(null);
    if (commit && pourCommits(ml)) onLog(ml, 'pour');
  };
  const gesture = Gesture.Pan()
    .activateAfterLongPress(POUR_HOLD_MS)
    .withTestId('water-pour')
    .onStart(() => { runOnJS(begin)(); })
    .onUpdate((e) => { runOnJS(move)(-e.translationY); })
    .onEnd((_e, ok) => { runOnJS(finish)(ok); })
    .onFinalize((_e, ok) => { if (!ok) runOnJS(finish)(false); });

  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const shown = total + (pour ?? 0);
  const pouring = pour != null;
  const done = goal > 0 && total >= goal;
  return (
    <GestureDetector gesture={gesture}>
      <View
        testID="water-tank"
        accessibilityLabel={t('waterScreen.tankLabel', { total: fmt(total), goal: fmt(goal) })}
        accessibilityHint={t('waterScreen.pourHint')}
        onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}
        style={[styles.tank, { backgroundColor: colors.surface, borderRadius: radius.card, borderColor: pouring ? colors.water : 'transparent' }, theme.shadow(2)]}
      >
        <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: colors.waterSoft }, fill]}>
          <View style={[styles.edge, { backgroundColor: colors.water }]} />
        </Animated.View>
        <KitText size="label" role="bodySemi" tone="text2">{t('home.waterToday')}</KitText>
        <View style={styles.valueRow} accessible accessibilityRole="summary">
          <KitText size="hero" role="display" tabular tone={pouring ? 'water' : 'text'}>{fmt(shown)}</KitText>
          <KitText size="subhead" role="bodyBold" tone="text2">{t('home.ml')}</KitText>
        </View>
        <KitText tone="text2" tabular>{done ? t('waterScreen.tank.reached', { goal }) : t('waterScreen.tank.toGo', { left: goal - total, goal })}</KitText>
        {since !== undefined ? <Since drinks={since} /> : null}
        {ghost ? <KitText size="label" tone="text2">{ghostText(t, ghost, fmt)}</KitText> : null}
        {crab && !pouring ? <Crab total={total} goal={goal} {...crab} /> : null}
        {pouring ? (
          <Animated.View key="tip" entering={moving ? FadeIn.duration(motion.fast) : undefined} exiting={moving ? FadeOut.duration(motion.fast) : undefined} style={[styles.tip, { backgroundColor: colors.accent, borderRadius: radius.md }]}>
            <KitText role="bodyBold" tone="onAccent" tabular>{pour >= 10 ? t('waterScreen.pourAmount', { ml: fmt(pour) }) : t('waterScreen.pourStart')}</KitText>
          </Animated.View>
        ) : null}
        <View style={styles.quick}>
          {QUICK_ML.map((ml) => (
            <Chip key={ml} block variant="tank" label={`+${ml}`} onPress={() => onLog(ml, 'quick')} testID={`water-quick-${ml}`} />
          ))}
        </View>
      </View>
    </GestureDetector>
  );
}

/** "Since last water 01:38:00", redrawn every second; "No water logged yet today" before the first drink. */
function Since({ drinks }: { drinks: readonly { at: Date }[] }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = sinceLast(drinks, now);
  const text = s === null ? t('waterScreen.tank.none') : t('waterScreen.tank.since', { time: s < 0 ? '--:--:--' : hms(s) });
  return <KitText size="label" tone="text2" tabular>{text}</KitText>;
}

function ghostText(t: TFunction, g: Ghost, fmt: (n: number) => string): string {
  switch (g.code) {
    case 'started': return t('waterScreen.ghost.started', { time: minClock(g.min) });
    case 'doneAt': return t('waterScreen.ghost.doneAt', { time: minClock(g.min) });
    case 'doneHad': return t('waterScreen.ghost.doneHad', { ml: fmt(g.ml) });
    case 'ahead': return t('waterScreen.ghost.ahead', { ml: fmt(g.ml) });
    case 'behind': return t('waterScreen.ghost.behind', { ml: fmt(g.ml) });
    default: return t('waterScreen.ghost.even');
  }
}

const styles = StyleSheet.create({
  tank: { padding: 16, paddingBottom: 20, gap: 4, overflow: 'hidden', borderWidth: 2 },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  edge: { height: 4, opacity: 0.6 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' },
  tip: { position: 'absolute', top: 16, right: 16, paddingHorizontal: 16, paddingVertical: 8 },
  quick: { flexDirection: 'row', gap: 8, marginTop: 12 },
});

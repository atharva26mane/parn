import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Chip, Icons, KitText } from '../components/kit';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { fillLevel, pourCommits, pourMl, pourTicked, POUR_HOLD_MS } from './pour';

export const QUICK_ML = [100, 200, 250, 500] as const;

type Props = { total: number; goal: number; onLog: (ml: number, how: 'pour' | 'quick') => void };

/**
 * Daily Log's water tank: today's total over water that fills toward the goal. Hold the card, then drag up
 * to pour (a tick every 50 ml, let go to log), or tap a quick amount.
 */
export function Tank({ total, goal, onLog }: Props) {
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
  return (
    <View style={styles.wrap}>
      <GestureDetector gesture={gesture}>
        <View
          testID="water-tank"
          accessible
          accessibilityRole="summary"
          accessibilityLabel={t('waterScreen.tankLabel', { total: fmt(total), goal: fmt(goal) })}
          accessibilityHint={t('waterScreen.pourHint')}
          onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}
          style={[styles.tank, { backgroundColor: colors.surface, borderRadius: radius.card, borderColor: pouring ? colors.water : 'transparent' }, theme.shadow(1)]}
        >
          <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: colors.waterSoft }, fill]}>
            <View style={[styles.edge, { backgroundColor: colors.water }]} />
          </Animated.View>
          <KitText size="label" role="bodySemi" tone="text2">{t('home.waterToday')}</KitText>
          <View style={styles.valueRow}>
            <KitText size="hero" role="display" tabular tone={pouring ? 'water' : 'text'}>{fmt(shown)}</KitText>
            <KitText size="subhead" role="bodyBold" tone="text2">{t('home.ml')}</KitText>
          </View>
          <KitText size="label" tone="text2">{t('waterScreen.ofGoal', { goal: fmt(goal) })}</KitText>
          <View style={styles.tipRow}>
            {pouring ? (
              <Animated.View key="tip" entering={moving ? FadeIn.duration(motion.fast) : undefined} exiting={moving ? FadeOut.duration(motion.fast) : undefined} style={[styles.tip, { backgroundColor: colors.accent, borderRadius: radius.md }]}>
                <KitText role="bodyBold" tone="onAccent" tabular>{pour >= 10 ? t('waterScreen.pourAmount', { ml: fmt(pour) }) : t('waterScreen.pourStart')}</KitText>
              </Animated.View>
            ) : (
              <KitText size="caption" tone="text3">{t('waterScreen.pourHint')}</KitText>
            )}
          </View>
        </View>
      </GestureDetector>
      <View style={styles.quick}>
        {QUICK_ML.map((ml) => (
          <Chip key={ml} variant="amount" icon={Icons.Plus} label={String(ml)} onPress={() => onLog(ml, 'quick')} testID={`water-quick-${ml}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  tank: { padding: 20, minHeight: 240, gap: 4, overflow: 'hidden', borderWidth: 2, justifyContent: 'flex-end' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  edge: { height: 4, opacity: 0.6 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' },
  tipRow: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
  tip: { alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 8 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

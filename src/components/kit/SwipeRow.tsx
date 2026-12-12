import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { SWIPE_PX, swipeAction } from '../../logic/todos';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { PencilSimple, Trash } from './icons';

/**
 * Daily Log's .ds-swipe: a list row that swipes right to edit (theme colour) and left to delete (red), with Daily Log's 88 px rule.
 * The icon grows a little and the phone ticks when the swipe has gone far enough. Delete gives a warn vibration.
 * Screen reader users get the same two actions from the actions menu.
 */
export function SwipeRow({ label, onEdit, onDelete, children, testID }: { label: string; onEdit?: () => void; onDelete?: () => void; children: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const x = useSharedValue(0);
  const crossed = useSharedValue(0);
  const finish = (dx: number) => {
    const action = swipeAction(dx);
    if (action === 'edit' && onEdit) { haptic.tap(); onEdit(); }
    if (action === 'delete' && onDelete) { haptic.warn(); onDelete(); }
  };
  const tick = () => haptic.tick();
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      const dx = (e.translationX > 0 && !onEdit) || (e.translationX < 0 && !onDelete) ? e.translationX / 4 : e.translationX;
      x.set(dx);
      const over = Math.abs(dx) >= SWIPE_PX ? 1 : 0;
      if (over !== crossed.get()) { crossed.set(over); runOnJS(tick)(); }
    })
    .onEnd(() => {
      const dx = x.get();
      crossed.set(0);
      x.set(animate ? withSpring(0, motion.spring) : 0);
      runOnJS(finish)(dx);
    });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const editSide = useAnimatedStyle(() => ({ opacity: x.get() > 0 ? 1 : 0 }));
  const deleteSide = useAnimatedStyle(() => ({ opacity: x.get() < 0 ? 1 : 0 }));
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: animate && Math.abs(x.get()) >= SWIPE_PX ? 1.2 : 1 }] }));
  const actions = [
    ...(onEdit ? [{ name: 'edit', label: t('kit.edit') }] : []),
    ...(onDelete ? [{ name: 'delete', label: t('kit.delete') }] : []),
  ];
  return (
    <View testID={testID} style={styles.wrap}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.side, { backgroundColor: colors.accent }, editSide]}>
        <Animated.View style={grow}><PencilSimple size={size.iconMd} color={colors.onAccent} /></Animated.View>
        <KitText size="label" role="bodyBold" tone="onAccent">{t('kit.edit')}</KitText>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.side, styles.right, { backgroundColor: colors.bad }, deleteSide]}>
        <KitText size="label" role="bodyBold" tone="surface">{t('kit.delete')}</KitText>
        <Animated.View style={grow}><Trash size={size.iconMd} color={colors.surface} /></Animated.View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View accessible accessibilityLabel={label} accessibilityActions={actions} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'edit') onEdit?.(); if (e.nativeEvent.actionName === 'delete') onDelete?.(); }} style={[styles.front, { backgroundColor: colors.surface }, row]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24 },
  right: { justifyContent: 'flex-end' },
  front: { minHeight: size.swipeMin, justifyContent: 'center' },
});

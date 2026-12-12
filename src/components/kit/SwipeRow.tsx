import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { SWIPE_PX, swipeAction } from '../../logic/todos';
import { useTheme } from '../../theme/core';
import { motion } from '../../theme/motion';
import { PencilSimple, Trash } from './icons';

/**
 * A list row that swipes right to edit and left to delete (Daily Log's 88 px rule).
 * Screen reader users get the same two actions from the actions menu.
 */
export function SwipeRow({ label, onEdit, onDelete, children, testID }: { label: string; onEdit?: () => void; onDelete?: () => void; children: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const x = useSharedValue(0);
  const crossed = useSharedValue(0);
  const finish = (dx: number) => {
    const action = swipeAction(dx);
    if (action === 'edit' && onEdit) { haptic.tap(); onEdit(); }
    if (action === 'delete' && onDelete) { haptic.warning(); onDelete(); }
  };
  const tick = () => haptic.tick();
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      const dx = (e.translationX > 0 && !onEdit) || (e.translationX < 0 && !onDelete) ? e.translationX / 4 : e.translationX;
      x.value = dx;
      const over = Math.abs(dx) >= SWIPE_PX ? 1 : 0;
      if (over !== crossed.value) { crossed.value = over; runOnJS(tick)(); }
    })
    .onEnd(() => {
      const dx = x.value;
      crossed.value = 0;
      x.value = withSpring(0, motion.spring);
      runOnJS(finish)(dx);
    });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const actions = [
    ...(onEdit ? [{ name: 'edit', label: t('kit.edit') }] : []),
    ...(onDelete ? [{ name: 'delete', label: t('kit.delete') }] : []),
  ];
  return (
    <View testID={testID} style={[styles.wrap, { borderRadius: radius.md }]}>
      <View style={[StyleSheet.absoluteFill, styles.under]}>
        <View style={[styles.side, { backgroundColor: colors.accentSoft }]}><PencilSimple size={22} color={colors.accent} weight="bold" /></View>
        <View style={[styles.side, styles.right, { backgroundColor: colors.danger }]}><Trash size={22} color={colors.onPrimary} weight="bold" /></View>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View accessible accessibilityLabel={label} accessibilityActions={actions} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'edit') onEdit?.(); if (e.nativeEvent.actionName === 'delete') onDelete?.(); }} style={[{ backgroundColor: colors.surface }, row]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  under: { flexDirection: 'row' },
  side: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  right: { alignItems: 'flex-end' },
});

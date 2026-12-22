import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { PencilSimple, Trash } from './icons';

/** DLN: a swipe "arms" past a third of the row's width, and never less than 80 px. */
export function swipeArmPx(width: number): number {
  'worklet';
  return Math.max(80, width * 0.3);
}
/** DLN: the row follows the finger up to 85% of its width. */
export function swipeLimit(dx: number, width: number): number {
  'worklet';
  const lim = width > 0 ? width * 0.85 : Math.abs(dx);
  return Math.sign(dx) * Math.min(Math.abs(dx), lim);
}

// Rows deleted in the last few seconds, by rowKey: when one comes back (Undo), it fades in again (DLN `restoring`).
const deletedAt = new Map<string, number>();
const RESTORE_WINDOW = 8000;
/** Tests only. */
export function clearSwipeMemory(): void { deletedAt.clear(); }
function rememberDeleted(key: string | undefined): void { if (key) deletedAt.set(key, Date.now()); }
/** True once, when a row with this key was deleted a moment ago (so it is coming back after Undo). */
function takeRestored(key: string | undefined): boolean {
  if (!key) return false;
  const at = deletedAt.get(key);
  if (at === undefined) return false;
  deletedAt.delete(key);
  return Date.now() - at <= RESTORE_WINDOW;
}

const MOVE = { duration: motion.base, easing: motion.ease };

/**
 * Daily Log's .ds-swipe: a list row that swipes right to edit (theme colour) and left to delete (red).
 * Past max(80 px, 30% of the width) the action arms: the icon grows and the phone ticks. On delete (warn vibration)
 * the row slides out, fades, closes up, and only then calls onDelete; give `rowKey` and the row fades back in after Undo.
 * Screen reader users get the same two actions from the actions menu. With motion off the row only fades.
 */
export function SwipeRow({ label, onEdit, onDelete, rowKey, children, testID }: { label: string; onEdit?: () => void; onDelete?: () => void; rowKey?: string; children: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const armed = useSharedValue(0);
  const grown = useSharedValue(1);
  const fade = useSharedValue(1);
  const rise = useSharedValue(0);
  const shut = useSharedValue(1); // 1 open, 0 closed up
  const closing = useSharedValue(0);
  // Counts finished deletes: if the parent did not remove the row, it opens again shortly after.
  const [deletes, setDeletes] = useState(0);

  const restore = () => { x.set(0); fade.set(1); shut.set(1); closing.set(0); rise.set(0); };

  // Undo: a row deleted a moment ago comes back with DLN's enter (rise 8 px and fade in, 220 ms).
  useEffect(() => {
    if (!takeRestored(rowKey)) return;
    fade.set(0);
    fade.set(withTiming(1, MOVE));
    if (animate) { rise.set(8); rise.set(withTiming(0, MOVE)); }
    // Only on mount: a row that is already showing never replays this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // If the parent kept the row (nothing was removed) or reuses it for the next item, open it again.
  const shownLabel = useRef(label);
  useEffect(() => {
    if (shownLabel.current === label) return;
    shownLabel.current = label;
    restore();
  }, [label]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!deletes) return;
    const id = setTimeout(restore, 600);
    return () => clearTimeout(id);
  }, [deletes]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishDelete = () => {
    rememberDeleted(rowKey);
    onDelete?.();
    setDeletes((n) => n + 1);
  };
  const remove = () => {
    if (!onDelete) return;
    haptic.warn();
    const collapse = () => {
      'worklet';
      closing.set(1);
      shut.set(animate ? withTiming(0, MOVE, (ok) => { if (ok) runOnJS(finishDelete)(); }) : 0);
      if (!animate) runOnJS(finishDelete)();
    };
    if (animate) x.set(withTiming(-Math.max(width.get(), 1), MOVE));
    fade.set(withDelay(animate ? 180 : 0, withTiming(0, MOVE, (ok) => { if (ok) collapse(); })));
  };
  const edit = () => { haptic.tap(); onEdit?.(); };
  const tick = () => haptic.tick();
  const canEdit = !!onEdit;
  const canDelete = !!onDelete;

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      const raw = (e.translationX > 0 && !canEdit) || (e.translationX < 0 && !canDelete) ? e.translationX / 4 : e.translationX;
      const dx = swipeLimit(raw, width.get());
      x.set(dx);
      const over = Math.abs(raw) > swipeArmPx(width.get()) && ((raw > 0 && canEdit) || (raw < 0 && canDelete)) ? 1 : 0;
      if (over !== armed.get()) {
        armed.set(over);
        grown.set(animate ? withTiming(over ? 1.2 : 1, { duration: motion.fast, easing: motion.easeSpring }) : 1);
        runOnJS(tick)();
      }
    })
    .onEnd(() => {
      const dx = x.get();
      const was = armed.get();
      armed.set(0);
      grown.set(1);
      if (was && dx < 0) { runOnJS(remove)(); return; }
      x.set(animate ? withTiming(0, MOVE) : 0);
      if (was && dx > 0) runOnJS(edit)();
    });

  const wrap = useAnimatedStyle(() => (closing.get() ? { height: height.get() * shut.get(), opacity: fade.get() } : { opacity: fade.get(), transform: [{ translateY: rise.get() }] }));
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const editSide = useAnimatedStyle(() => ({ opacity: x.get() > 0 ? 1 : 0 }));
  const deleteSide = useAnimatedStyle(() => ({ opacity: x.get() < 0 ? 1 : 0 }));
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: grown.get() }] }));
  const actions = [
    ...(onEdit ? [{ name: 'edit', label: t('kit.edit') }] : []),
    ...(onDelete ? [{ name: 'delete', label: t('kit.delete') }] : []),
  ];
  const measure = (e: LayoutChangeEvent) => {
    if (closing.get()) return;
    width.set(e.nativeEvent.layout.width);
    height.set(e.nativeEvent.layout.height);
  };
  return (
    <Animated.View testID={testID} onLayout={measure} style={[styles.wrap, wrap]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.side, { backgroundColor: colors.accent }, editSide]}>
        <Animated.View style={grow}><PencilSimple size={size.iconMd} color={colors.onAccent} /></Animated.View>
        <KitText size="label" role="bodyBold" tone="onAccent">{t('kit.edit')}</KitText>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.side, styles.right, { backgroundColor: colors.bad }, deleteSide]}>
        <KitText size="label" role="bodyBold" tone="surface">{t('kit.delete')}</KitText>
        <Animated.View style={grow}><Trash size={size.iconMd} color={colors.surface} /></Animated.View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View accessible accessibilityLabel={label} accessibilityActions={actions} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'edit') edit(); if (e.nativeEvent.actionName === 'delete') remove(); }} style={[styles.front, { backgroundColor: colors.surface }, row]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24 },
  right: { justifyContent: 'flex-end' },
  front: { minHeight: size.swipeMin, justifyContent: 'center' },
});

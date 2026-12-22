import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { X } from './icons';
import { KitText } from './KitText';
import { ToastProvider } from './Toast';

/** DLN's drag rule: close past a quarter of the sheet's height, or on a quick flick after 24 px. */
export function shouldCloseOnDrag(dy: number, velocityY: number, sheetHeight: number): boolean {
  'worklet';
  return dy > sheetHeight * motion.sheetDragRatio || (velocityY > motion.sheetDragVelocity && dy > motion.sheetDragMin);
}

/**
 * Daily Log's .ds-sheet: slides up over a dimmed page, page-coloured with radius 28 at the top, a grab handle and a title row with a close button.
 * Drag it down, tap outside, press the close button or use the back button to close.
 * Opens in 340 ms on DLN's sheet curve and closes fast (160 ms ease-in), with a tap vibration both ways.
 * With reduced motion or battery saver it only fades (100 ms), and a drag fades it instead of moving it.
 */
export function BottomSheet({ visible, onClose, title, children, testID, toasts, doneLabel }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; testID?: string; toasts?: boolean; doneLabel?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Stay on screen while the closing slide plays. Updated during render (React's "previous value" pattern).
  const [prevVisible, setPrevVisible] = useState(visible);
  const [closing, setClosing] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    setClosing(!visible);
  }
  const shown = visible || closing;
  const y = useSharedValue(animate ? height : 0);
  const scrim = useSharedValue(0);
  // With motion off, a drag dims the sheet instead of moving it (DLN).
  const dragFade = useSharedValue(1);
  const sheetHeight = useSharedValue(height);
  const wasOpen = useRef(false);

  useEffect(() => {
    const done = () => setClosing(false);
    if (visible) {
      wasOpen.current = true;
      haptic.tap();
      dragFade.set(1);
      if (animate) {
        y.set(withTiming(0, motion.sheetOpen));
        scrim.set(withTiming(1, motion.scrimOpen));
      } else {
        y.set(0);
        scrim.set(withTiming(1, motion.sheetFade));
      }
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    haptic.tap();
    if (animate) {
      scrim.set(withTiming(0, motion.scrimClose));
      y.set(withTiming(Math.max(height, sheetHeight.get()), motion.sheetClose, (finished) => { if (finished) runOnJS(done)(); }));
    } else {
      scrim.set(withTiming(0, motion.sheetFade, (finished) => { if (finished) runOnJS(done)(); }));
    }
  }, [animate, dragFade, height, scrim, sheetHeight, visible, y]);

  const drag = Gesture.Pan()
    .onUpdate((e) => {
      const dy = Math.max(0, e.translationY);
      if (animate) y.set(dy);
      else dragFade.set(1 - Math.min(0.6, dy / 400));
    })
    .onEnd((e) => {
      const dy = Math.max(0, e.translationY);
      if (shouldCloseOnDrag(dy, e.velocityY, sheetHeight.get())) runOnJS(onClose)();
      else if (animate) y.set(withTiming(0, { duration: motion.slow, easing: motion.ease }));
      else dragFade.set(1);
    });

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], opacity: animate ? 1 : scrim.get() * dragFade.get() }));
  const back = useAnimatedStyle(() => ({ opacity: scrim.get() }));

  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, back]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kit.close')} style={styles.fill} onPress={onClose} />
        </Animated.View>
        <Animated.View testID={testID} accessibilityViewIsModal onLayout={(e) => sheetHeight.set(e.nativeEvent.layout.height)} style={[styles.sheet, { backgroundColor: colors.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingBottom: insets.bottom + 24, maxHeight: height * 0.92 }, theme.shadow(2), sheet]}>
          <SheetToasts on={!!toasts}>
          <GestureDetector gesture={drag}>
            <View>
              <View style={styles.grab} accessibilityLabel={t('kit.dragToClose')}>
                <View style={[styles.handle, { backgroundColor: colors.line, borderRadius: radius.pill }]} />
              </View>
              {title ? (
                <View style={styles.head}>
                  <KitText size="title" role="bodyBold" header style={styles.grow}>{title}</KitText>
                  {/* DLN's r5 sheets (forest, leaderboard) close with a "Done" word button instead of the X. */}
                  {doneLabel ? <Button variant="ghost" label={doneLabel} onPress={onClose} testID={testID ? `${testID}-done` : undefined} /> : <IconButton icon={X} label={t('kit.close')} variant="plain" onPress={onClose} />}
                </View>
              ) : null}
            </View>
          </GestureDetector>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          </SheetToasts>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** With `toasts`, the sheet shows its own toasts near its bottom edge (a toast from the page below would be hidden by it).
 * They sit inside the sheet, so screen readers that keep to the sheet still reach them. */
function SheetToasts({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <ToastProvider bottomOffset={24}>{children}</ToastProvider> : <>{children}</>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  grab: { height: 24, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  handle: { width: size.handleW, height: size.handleH },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, marginBottom: 16 },
  grow: { flex: 1 },
  body: { paddingHorizontal: 16, gap: 16 },
});

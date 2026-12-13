import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { IconButton } from './IconButton';
import { X } from './icons';
import { KitText } from './KitText';
import { ToastProvider } from './Toast';

const CLOSE_DRAG = 120;

/**
 * Daily Log's .ds-sheet: slides up over a dimmed page, page-coloured with radius 28 at the top, a grab handle and a title row with a close button.
 * Drag it down, tap outside, press the close button or use the back button to close.
 * With reduced motion or battery saver it only fades (Daily Log rule 6).
 */
export function BottomSheet({ visible, onClose, title, children, testID, toasts }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; testID?: string; toasts?: boolean }) {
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

  useEffect(() => {
    const done = () => setClosing(false);
    if (visible) {
      haptic.tap();
      y.set(animate ? withTiming(0, { duration: motion.slow, easing: motion.ease }) : 0);
      scrim.set(withTiming(1, { duration: motion.base, easing: motion.ease }));
    } else if (animate) {
      scrim.set(withTiming(0, { duration: motion.base, easing: motion.ease }));
      y.set(withTiming(height, { duration: motion.base, easing: motion.ease }, (finished) => { if (finished) runOnJS(done)(); }));
    } else {
      scrim.set(withTiming(0, { duration: motion.base, easing: motion.ease }, (finished) => { if (finished) runOnJS(done)(); }));
    }
  }, [animate, height, scrim, visible, y]);

  const drag = Gesture.Pan()
    .onUpdate((e) => { y.set(Math.max(0, e.translationY)); })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DRAG || e.velocityY > 900) runOnJS(onClose)();
      else y.set(withSpring(0, motion.spring));
    });

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], opacity: animate ? 1 : scrim.get() }));
  const back = useAnimatedStyle(() => ({ opacity: scrim.get() }));

  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, back]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kit.close')} style={styles.fill} onPress={onClose} />
        </Animated.View>
        <Animated.View testID={testID} accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingBottom: insets.bottom + 24, maxHeight: height * 0.92 }, theme.shadow(2), sheet]}>
          <SheetToasts on={!!toasts}>
          <GestureDetector gesture={drag}>
            <View>
              <View style={styles.grab} accessibilityLabel={t('kit.dragToClose')}>
                <View style={[styles.handle, { backgroundColor: colors.line, borderRadius: radius.pill }]} />
              </View>
              {title ? (
                <View style={styles.head}>
                  <KitText size="title" role="bodyBold" header style={styles.grow}>{title}</KitText>
                  <IconButton icon={X} label={t('kit.close')} variant="plain" onPress={onClose} />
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

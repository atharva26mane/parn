import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { KitText } from './KitText';

const CLOSE_DRAG = 120;

/** A sheet that slides up from the bottom. Drag it down, tap outside, or use the back button to close. */
export function BottomSheet({ visible, onClose, title, children, testID }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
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
  const y = useSharedValue(height);
  const scrim = useSharedValue(0);

  useEffect(() => {
    const ms = animate ? motion.base : 0;
    if (visible) {
      haptic.tap();
      y.set(animate ? withSpring(0, motion.spring) : 0);
      scrim.set(withTiming(1, { duration: ms }));
    } else {
      const done = () => setClosing(false);
      scrim.set(withTiming(0, { duration: ms }));
      y.set(withTiming(height, { duration: ms, easing: motion.ease }, (finished) => { if (finished) runOnJS(done)(); }));
    }
  }, [animate, height, scrim, visible, y]);

  const drag = Gesture.Pan()
    .onUpdate((e) => { y.set(Math.max(0, e.translationY)); })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DRAG || e.velocityY > 900) runOnJS(onClose)();
      else y.set(withSpring(0, motion.spring));
    });

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const back = useAnimatedStyle(() => ({ opacity: scrim.get() }));

  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, back]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kit.close')} style={styles.fill} onPress={onClose} />
        </Animated.View>
        <Animated.View testID={testID} accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.background, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingBottom: insets.bottom + 16, maxHeight: height * 0.9 }, sheet]}>
          <GestureDetector gesture={drag}>
            <View style={styles.handleArea} accessibilityLabel={t('kit.dragToClose')}>
              <View style={[styles.handle, { backgroundColor: colors.border, borderRadius: radius.pill }]} />
              {title ? <KitText size="title" role="displayBold" header align="center">{title}</KitText> : null}
            </View>
          </GestureDetector>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  handleArea: { alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 24 },
  handle: { width: 40, height: 4 },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
});

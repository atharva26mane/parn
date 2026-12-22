// Daily Log Next's offline bar (features/today/HomeCards OfflineBar, 01-main.css #offline-bar): a dark pill at the
// top while the phone is offline, "Back online. Syncing now." for 1.8 s when the connection returns.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KitText } from '../components/kit';
import { C } from '../dln/design/jsPalette';
import { useTheme } from '../theme';
import { motion, useMotionEnabled } from '../theme/motion';

/** How long "Back online" stays (DLN 1800 ms). */
export const BACK_ONLINE_MS = 1800;

export type OfflineState = { show: boolean; msg: 'off' | 'back' };

/** What the bar does when the connection changes: offline shows it; online says "Back online" only if it was showing. */
export function offlineStep(cur: OfflineState, online: boolean): OfflineState & { hideLater: boolean } {
  if (!online) return { show: true, msg: 'off', hideLater: false };
  if (cur.show) return { show: true, msg: 'back', hideLater: true };
  return { ...cur, hideLater: false };
}

export function OfflineBar() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const animate = useMotionEnabled();
  const [st, setSt] = useState<OfflineState>({ show: false, msg: 'off' });
  const cur = useRef(st);
  const hide = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const sub = NetInfo.addEventListener((s) => {
      const online = !!s.isConnected && s.isInternetReachable !== false;
      const next = offlineStep(cur.current, online);
      clearTimeout(hide.current);
      cur.current = { show: next.show, msg: next.msg };
      setSt(cur.current);
      if (next.hideLater) {
        hide.current = setTimeout(() => {
          cur.current = { ...cur.current, show: false };
          setSt(cur.current);
        }, BACK_ONLINE_MS);
      }
    });
    return () => {
      clearTimeout(hide.current);
      sub();
    };
  }, []);

  // In: 300 ms expo-out rise, 200 ms fade. Out: 140 ms ease-in. With motion off, a 100 ms fade only.
  const p = useSharedValue(0);
  useEffect(() => {
    const to = st.show ? 1 : 0;
    p.set(withTiming(to, animate ? (st.show ? { duration: 300, easing: motion.easeOutExpo } : { duration: 140, easing: motion.easeIn }) : { duration: 100, easing: Easing.linear }));
  }, [animate, p, st.show]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.get() * 1.5),
    transform: [{ translateY: animate ? (1 - p.get()) * -80 : 0 }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={[styles.bar, { top: insets.top + 10, backgroundColor: C.c_40513b, borderRadius: 16 }, theme.shadow(2), style]}
      accessibilityElementsHidden={!st.show}
      importantForAccessibility={st.show ? 'auto' : 'no-hide-descendants'}
      testID="home-offline"
    >
      {/* Kept while it fades out; hidden from screen readers while not shown. */}
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.c_fefae0} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
        <Path d="M12 20h.01" />
        <Path d="M8.5 16.429a5 5 0 0 1 7 0" />
        <Path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
        <Path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
        <Path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
        <Path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
        <Path d="m2 2 20 20" />
      </Svg>
      <View style={styles.grow}>
        <KitText size="label" role="bodySemi" style={{ color: C.c_fefae0 }}>{t(`home.offline.${st.msg}`)}</KitText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 12, right: 12, zIndex: 20, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14 },
  grow: { flex: 1 },
});

import { useEffect, useRef, useSyncExternalStore, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { BlurTargetView, BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { ClockCounterClockwise, DotsThree, Drop, GearSix, House, type Icon } from './icons';
import { Fab } from './Fab';
import { CountDot } from './CountDot';
import { Tappable } from './Tappable';

export type TabKey = 'Home' | 'Water' | 'History' | 'More' | 'Settings';
const ICONS: Record<TabKey, Icon> = { Home: House, Water: Drop, History: ClockCounterClockwise, More: DotsThree, Settings: GearSix };

/** DLN: the fade behind the bar is 118 px plus the bottom safe area. */
const FADE = 118;
/** DLN pages leave 96 px plus the bottom safe area under their content, so nothing hides behind the bar. */
export const TAB_BAR_SPACE = 96;

/**
 * DLN .edge-blur: four backdrop blurs (1.5, 3, 7 and 14 px), each strongest at the bottom. RN has no CSS mask, so each
 * layer covers the part of the strip where DLN's mask is fully on (100%, 62%, 42%, 26% from the bottom; the first
 * one's mask fades from 55%), and the page-colour fade on top hides their upper edges.
 */
export const BLUR_LAYERS = [
  { px: 1.5, h: 0.78 },
  { px: 3, h: 0.62 },
  { px: 7, h: 0.42 },
  { px: 14, h: 0.26 },
] as const;

type ViewRef = ComponentRef<typeof View>;
// The screen content the blur reads (Android's blur needs a BlurTargetView around what it blurs). The focused tab
// screen registers it through <TabBlurTarget>; without one the bar keeps the plain fade.
let blurTarget: RefObject<ViewRef | null> | null = null;
const blurSubs = new Set<() => void>();
function setBlurTarget(t: RefObject<ViewRef | null> | null): void {
  blurTarget = t;
  blurSubs.forEach((f) => f());
}
function useBlurTarget(): RefObject<ViewRef | null> | null {
  return useSyncExternalStore((f) => { blurSubs.add(f); return () => blurSubs.delete(f); }, () => blurTarget, () => null);
}

/**
 * Wraps one tab screen so the tab bar can blur it (navigator `screenLayout`). Android only; elsewhere it adds nothing
 * and the bar keeps the plain fade.
 */
export function TabBlurTarget({ children }: { children: ReactNode }) {
  const ref = useRef<ViewRef>(null);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused || Platform.OS !== 'android') return;
    setBlurTarget(ref);
    return () => { if (blurTarget === ref) setBlurTarget(null); };
  }, [focused]);
  if (Platform.OS !== 'android') return <>{children}</>;
  return <BlurTargetView ref={ref} style={styles.fill}>{children}</BlurTargetView>;
}

/** Bottom padding a tab screen's scroll content needs so its last row clears the floating tab bar. */
export function useTabBarSpace(): number {
  return TAB_BAR_SPACE + useSafeAreaInsets().bottom;
}

/**
 * Daily Log's .ds-tabbar: a floating rounded bar (64 tall, radius 28, deep shadow) with the round + (52) inside it.
 * It floats over the page; behind it a soft fade in the page colour over four blur layers lets content scroll away under
 * it (DLN .edge-blur). The blur shows on Android when the focused screen is wrapped in <TabBlurTarget>; otherwise
 * (web, tests, an older build) only the fade shows. Tabs: Home, Water, the +, History, More. The current tab turns the theme colour with a filled
 * icon that lifts 1; a pressed tab's icon shrinks to 0.9 (the tab itself does not move). A count dot can sit on any tab.
 * The + turns into an x while its sheet is open.
 */
export function TabBar({ tabs, current, onTab, onPlus, plusLabel, plusOpen = false, badges = {} }: { tabs: { key: TabKey; label: string }[]; current: TabKey; onTab: (key: TabKey) => void; onPlus: () => void; plusLabel: string; plusOpen?: boolean; badges?: Partial<Record<TabKey, number>> }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
  const target = useBlurTarget();
  const fadeH = FADE + insets.bottom;
  // The + sits in the middle: with Home, Water, History, More that is two on each side, like Daily Log Next.
  const half = Math.ceil(tabs.length / 2);
  const item = (tab: { key: TabKey; label: string }) => <Tab key={tab.key} tab={tab} selected={tab.key === current} onPress={() => onTab(tab.key)} badge={badges[tab.key] ?? 0} />;
  return (
    <View style={[styles.outer, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
      {Platform.OS === 'android' && target ? BLUR_LAYERS.map((l) => (
        <BlurView
          key={l.px}
          pointerEvents="none"
          testID={`tab-blur-${l.px}`}
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={l.px}
          blurReductionFactor={1}
          tint={theme.dark ? 'dark' : 'light'}
          style={[styles.fade, { height: Math.round(fadeH * l.h) }]}
        />
      )) : null}
      <Svg pointerEvents="none" style={[styles.fade, { height: fadeH }]} width="100%" height={fadeH}>
        <Defs>
          <LinearGradient id="tabFade" x1="0" y1="1" x2="0" y2="0">
            <Stop offset={0} stopColor={colors.bg} stopOpacity={1} />
            <Stop offset={1} stopColor={colors.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#tabFade)" />
      </Svg>
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderRadius: radius.xl }, theme.shadow(2)]}>
        {tabs.slice(0, half).map(item)}
        <View style={styles.plusSlot}>
          <Fab testID="tab-plus" label={plusLabel} expanded={plusOpen} onPress={onPlus} />
        </View>
        {tabs.slice(half).map(item)}
      </View>
    </View>
  );
}

const ICON_MOVE = { duration: motion.base, easing: motion.easeSpring };

function Tab({ tab, selected, onPress, badge }: { tab: { key: TabKey; label: string }; selected: boolean; onPress: () => void; badge: number }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const lift = useSharedValue(selected && animate ? -1 : 0);
  const press = useSharedValue(1);
  useEffect(() => { lift.set(animate ? withTiming(selected ? -1 : 0, ICON_MOVE) : 0); }, [animate, lift, selected]);
  const icon = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }, { scale: press.get() }] }));
  const IconC = ICONS[tab.key];
  return (
    <Tappable
      testID={`tab-${tab.key}`}
      label={tab.label}
      role="tab"
      state={{ selected }}
      onPress={onPress}
      hapticKind="tap"
      pressScale={1}
      onPressChange={(down) => { if (animate) press.set(withTiming(down ? 0.9 : 1, ICON_MOVE)); }}
      style={[styles.tab, { borderRadius: radius.lg }]}
    >
      <Animated.View style={icon}>
        <IconC size={size.iconMd} color={selected ? colors.accent : colors.text3} weight={selected ? 'fill' : 'regular'} />
        <View style={styles.badge}><CountDot count={badge} /></View>
      </Animated.View>
      {/* The bar is 64 tall: with a large phone text size (or a long Hindi or Marathi word) the label stays on one
          line and shrinks to fit, instead of spilling out of the bar. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.3}
        style={[theme.text('caption', 'bodySemi'), styles.label, { color: selected ? colors.accent : colors.text3 }]}
      >
        {tab.label}
      </Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  outer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { height: size.tabBar, flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, height: size.tabBar, alignItems: 'center', justifyContent: 'center', gap: 4 },
  badge: { position: 'absolute', top: -4, right: -8 },
  plusSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { textAlign: 'center', paddingHorizontal: 4 },
});

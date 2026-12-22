import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { ClockCounterClockwise, DotsThree, Drop, GearSix, House, type Icon } from './icons';
import { Fab } from './Fab';
import { CountDot } from './CountDot';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type TabKey = 'Home' | 'Water' | 'History' | 'More' | 'Settings';
const ICONS: Record<TabKey, Icon> = { Home: House, Water: Drop, History: ClockCounterClockwise, More: DotsThree, Settings: GearSix };

/** DLN: the fade behind the bar is 118 px plus the bottom safe area. */
const FADE = 118;
/** DLN pages leave 96 px plus the bottom safe area under their content, so nothing hides behind the bar. */
export const TAB_BAR_SPACE = 96;

/** Bottom padding a tab screen's scroll content needs so its last row clears the floating tab bar. */
export function useTabBarSpace(): number {
  return TAB_BAR_SPACE + useSafeAreaInsets().bottom;
}

/**
 * Daily Log's .ds-tabbar: a floating rounded bar (64 tall, radius 28, deep shadow) with the round + (52) inside it.
 * It floats over the page; behind it a soft fade in the page colour lets content scroll away under it (DLN .edge-blur,
 * without the blur layers). Tabs: Home, Water, the +, History, More. The current tab turns the theme colour with a filled
 * icon that lifts 1; a pressed tab's icon shrinks to 0.9 (the tab itself does not move). A count dot can sit on any tab.
 * The + turns into an x while its sheet is open.
 */
export function TabBar({ tabs, current, onTab, onPlus, plusLabel, plusOpen = false, badges = {} }: { tabs: { key: TabKey; label: string }[]; current: TabKey; onTab: (key: TabKey) => void; onPlus: () => void; plusLabel: string; plusOpen?: boolean; badges?: Partial<Record<TabKey, number>> }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
  // The + sits in the middle: with Home, Water, History, More that is two on each side, like Daily Log Next.
  const half = Math.ceil(tabs.length / 2);
  const item = (tab: { key: TabKey; label: string }) => <Tab key={tab.key} tab={tab} selected={tab.key === current} onPress={() => onTab(tab.key)} badge={badges[tab.key] ?? 0} />;
  return (
    <View style={[styles.outer, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
      <Svg pointerEvents="none" style={[styles.fade, { height: FADE + insets.bottom }]} width="100%" height={FADE + insets.bottom}>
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
  const { colors, radius } = useTheme();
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
      <KitText size="caption" role="bodySemi" tone={selected ? 'accent' : 'text3'} align="center">{tab.label}</KitText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { height: size.tabBar, flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, height: size.tabBar, alignItems: 'center', justifyContent: 'center', gap: 4 },
  badge: { position: 'absolute', top: -4, right: -8 },
  plusSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

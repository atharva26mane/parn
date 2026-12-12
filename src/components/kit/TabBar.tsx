import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { ClockCounterClockwise, GearSix, House, Plus, type Icon } from './icons';
import { CountDot } from './CountDot';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type TabKey = 'Home' | 'History' | 'Settings';
const ICONS: Record<TabKey, Icon> = { Home: House, History: ClockCounterClockwise, Settings: GearSix };

/**
 * Daily Log's .ds-tabbar: a floating rounded bar (64 tall, radius 28, deep shadow) with the round + (52) inside it.
 * Parn keeps its own tabs: Home, History, the +, Settings. The current tab turns the theme colour with a filled icon.
 * The + turns 45 degrees into an x while its sheet is open.
 */
export function TabBar({ tabs, current, onTab, onPlus, plusLabel, plusOpen = false, badges = {} }: { tabs: { key: TabKey; label: string }[]; current: TabKey; onTab: (key: TabKey) => void; onPlus: () => void; plusLabel: string; plusOpen?: boolean; badges?: Partial<Record<TabKey, number>> }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
  const animate = useMotionEnabled();
  const turn = useSharedValue(plusOpen ? 1 : 0);
  useEffect(() => { turn.set(animate ? withTiming(plusOpen ? 1 : 0, { duration: motion.base, easing: motion.easeSpring }) : plusOpen ? 1 : 0); }, [animate, plusOpen, turn]);
  const plusIcon = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 45}deg` }] }));
  const item = (tab: { key: TabKey; label: string }) => {
    const selected = tab.key === current;
    const IconC = ICONS[tab.key];
    return (
      <Tappable key={tab.key} testID={`tab-${tab.key}`} label={tab.label} role="tab" state={{ selected }} onPress={() => onTab(tab.key)} hapticKind="tap" style={[styles.tab, { borderRadius: radius.lg }]}>
        <View>
          <IconC size={size.iconMd} color={selected ? colors.accent : colors.text3} weight={selected ? 'fill' : 'regular'} />
          <View style={styles.badge}><CountDot count={badges[tab.key] ?? 0} /></View>
        </View>
        <KitText size="caption" role="bodySemi" tone={selected ? 'accent' : 'text3'} align="center">{tab.label}</KitText>
      </Tappable>
    );
  };
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  return (
    <View style={[styles.outer, { paddingBottom: insets.bottom + 12, backgroundColor: colors.bg }]} pointerEvents="box-none">
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderRadius: radius.xl }, theme.shadow(2)]}>
        {left.map(item)}
        <View style={styles.plusSlot}>
          <Tappable testID="tab-plus" label={plusLabel} state={{ expanded: plusOpen }} onPress={onPlus} pressedStyle={{ backgroundColor: colors.accentPress }} style={[styles.plus, { backgroundColor: colors.accent, borderRadius: radius.pill }, theme.shadow(2)]}>
            <Animated.View style={plusIcon}>
              <Plus size={size.iconLg} color={colors.onAccent} />
            </Animated.View>
          </Tappable>
        </View>
        {right.map(item)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 12 },
  bar: { height: size.tabBar, flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, height: size.tabBar, alignItems: 'center', justifyContent: 'center', gap: 4 },
  badge: { position: 'absolute', top: -4, right: -8 },
  plusSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plus: { width: size.fab, height: size.fab, alignItems: 'center', justifyContent: 'center' },
});

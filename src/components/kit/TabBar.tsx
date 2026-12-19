import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { ClockCounterClockwise, DotsThree, Drop, GearSix, House, type Icon } from './icons';
import { Fab } from './Fab';
import { CountDot } from './CountDot';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type TabKey = 'Home' | 'Water' | 'History' | 'More' | 'Settings';
const ICONS: Record<TabKey, Icon> = { Home: House, Water: Drop, History: ClockCounterClockwise, More: DotsThree, Settings: GearSix };

/**
 * Daily Log's .ds-tabbar: a floating rounded bar (64 tall, radius 28, deep shadow) with the round + (52) inside it.
 * Daily Log Next's tabs: Home, Water, the +, History, Settings (the + is the Fab in the middle). The current tab turns
 * the theme colour with a filled icon and lifts 1. A count dot can sit on any tab. The + turns into an x while its sheet is open.
 */
export function TabBar({ tabs, current, onTab, onPlus, plusLabel, plusOpen = false, badges = {} }: { tabs: { key: TabKey; label: string }[]; current: TabKey; onTab: (key: TabKey) => void; onPlus: () => void; plusLabel: string; plusOpen?: boolean; badges?: Partial<Record<TabKey, number>> }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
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
  // The + sits in the middle: with Home, Water, History, Settings that is two on each side, like Daily Log Next.
  const half = Math.ceil(tabs.length / 2);
  const left = tabs.slice(0, half);
  const right = tabs.slice(half);
  return (
    <View style={[styles.outer, { paddingBottom: insets.bottom + 12, backgroundColor: colors.bg }]} pointerEvents="box-none">
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderRadius: radius.xl }, theme.shadow(2)]}>
        {left.map(item)}
        <View style={styles.plusSlot}>
          <Fab testID="tab-plus" label={plusLabel} expanded={plusOpen} onPress={onPlus} />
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
});

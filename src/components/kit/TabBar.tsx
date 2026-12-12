import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/core';
import { ClockCounterClockwise, GearSix, House, Plus, type Icon } from './icons';
import { CountDot } from './CountDot';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type TabKey = 'Home' | 'History' | 'Settings';
const ICONS: Record<TabKey, Icon> = { Home: House, History: ClockCounterClockwise, Settings: GearSix };

/** Home, History, the round + in the middle, and Settings. The current tab has a filled icon and a bold label. */
export function TabBar({ tabs, current, onTab, onPlus, plusLabel, badges = {} }: { tabs: { key: TabKey; label: string }[]; current: TabKey; onTab: (key: TabKey) => void; onPlus: () => void; plusLabel: string; badges?: Partial<Record<TabKey, number>> }) {
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const item = (tab: { key: TabKey; label: string }) => {
    const selected = tab.key === current;
    const IconC = ICONS[tab.key];
    return (
      <Tappable key={tab.key} testID={`tab-${tab.key}`} label={tab.label} role="tab" state={{ selected }} onPress={() => onTab(tab.key)} hapticKind="tick" style={styles.tab}>
        <View>
          <IconC size={26} color={selected ? colors.text : colors.muted} weight={selected ? 'fill' : 'regular'} />
          <View style={styles.badge}><CountDot count={badges[tab.key] ?? 0} /></View>
        </View>
        <KitText size="caption" role={selected ? 'bodyBold' : 'bodyMedium'} tone={selected ? 'text' : 'muted'} align="center">{tab.label}</KitText>
      </Tappable>
    );
  };
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + 4 }]}>
      {left.map(item)}
      <View style={styles.plusSlot}>
        <Tappable testID="tab-plus" label={plusLabel} onPress={onPlus} hapticKind="press" pressScale={0.9} style={[styles.plus, { backgroundColor: colors.primary, borderColor: colors.surface, borderRadius: radius.pill }]}>
          <Plus size={28} weight="bold" color={colors.onPrimary} />
        </Tappable>
      </View>
      {right.map(item)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 56 },
  badge: { position: 'absolute', top: -4, right: -12 },
  plusSlot: { flex: 1, alignItems: 'center' },
  plus: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderWidth: 4, marginTop: -24, marginBottom: 4 },
});

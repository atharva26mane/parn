import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme, type Palette } from '../../theme/core';
import { usePop } from '../../theme/motion';
import { KitText } from './KitText';
import { Ring } from './Ring';

/**
 * Daily Log's hero card (.ds-card + .ds-hero): a label, the big number (heavy 56) with a small unit,
 * a line under it, an optional ring on the right, and an optional row of chips or buttons under it.
 * The number pops (DLN pop()) when it changes.
 */
export function HeroCard({ label, value, unit, caption, pct, ringColor = 'accent', ringLabel, ringText, children }: { label: string; value: string; unit?: string; caption?: string; pct?: number; ringColor?: keyof Palette; ringLabel?: string; ringText?: string; children?: ReactNode }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const pop = usePop(value);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)]}>
      <View style={styles.row}>
        <View style={styles.text}>
          <KitText size="label" role="bodySemi" tone="text2">{label}</KitText>
          <View style={styles.valueRow}>
            <Animated.View style={pop}><KitText size="hero" role="display" tabular>{value}</KitText></Animated.View>
            {unit ? <KitText size="subhead" role="bodyBold" tone="text2">{unit}</KitText> : null}
          </View>
          {caption ? <KitText size="label" tone="text2" style={styles.caption}>{caption}</KitText> : null}
        </View>
        {pct !== undefined ? (
          <Ring pct={pct} size={96} stroke={10} color={ringColor} label={ringLabel}>
            {ringText ? <KitText size="label" role="bodyBold" tabular>{ringText}</KitText> : null}
          </Ring>
        ) : null}
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  text: { flex: 1, gap: 4 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' },
  caption: { marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
});

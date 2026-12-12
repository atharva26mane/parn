import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { KitText } from './KitText';
import { Ring } from './Ring';

/** The one big card at the top of a screen: a label, a big number, a line under it, and an optional ring. */
export function HeroCard({ label, value, unit, caption, pct, ringLabel, children }: { label: string; value: string; unit?: string; caption?: string; pct?: number; ringLabel?: string; children?: ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.accentSoft, borderRadius: radius.card }]}>
      <View style={styles.row}>
        <View style={styles.text}>
          <KitText size="label" role="bodySemi" tone="muted">{label}</KitText>
          <View style={styles.valueRow}>
            <KitText size="hero" role="display">{value}</KitText>
            {unit ? <KitText size="subhead" role="bodySemi" tone="muted">{unit}</KitText> : null}
          </View>
          {caption ? <KitText size="label" tone="muted">{caption}</KitText> : null}
        </View>
        {pct !== undefined ? <Ring pct={pct} size={96} stroke={10} label={ringLabel} /> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 24, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  text: { flex: 1, gap: 4 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
});

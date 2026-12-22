import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { KitText } from './KitText';

/** Daily Log's .ds-header: the page title (heavy 30), an optional line under it, and buttons on the right. `style` changes its spacing (DLN's More page uses 8 above the title). */
export function PageHeader({ title, subtitle, eyebrow, right, style }: { title: string; subtitle?: string; eyebrow?: string; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.text}>
        {eyebrow ? <KitText size="label" role="bodySemi" tone="text2">{eyebrow}</KitText> : null}
        <KitText size="heading" role="display" header>{title}</KitText>
        {subtitle ? <KitText size="label" tone="text2">{subtitle}</KitText> : null}
      </View>
      {right ? <View style={styles.actions}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 16, paddingBottom: 12 },
  text: { flex: 1, gap: 4 },
  actions: { flexDirection: 'row', gap: 8 },
});

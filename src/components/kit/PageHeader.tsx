import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KitText } from './KitText';

/** The big title at the top of a tab, with an optional line above it and something on the right. */
export function PageHeader({ title, eyebrow, right }: { title: string; eyebrow?: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        {eyebrow ? <KitText size="label" role="bodySemi" tone="muted">{eyebrow}</KitText> : null}
        <KitText size="heading" role="display" header>{title}</KitText>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 16, paddingBottom: 8 },
  text: { flex: 1, gap: 4 },
});

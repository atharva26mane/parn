import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { Button } from './Button';
import type { Icon } from './icons';
import { KitText } from './KitText';

const ART = 120; // Daily Log's .ds-empty-art

/** Daily Log's .ds-empty: a large icon in the theme colour, a title, one line, and the one thing to do. */
export function EmptyState({ icon: IconC, title, body, actionLabel, onAction }: { icon: Icon; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={styles.art}>
        <IconC size={ART * 0.6} color={colors.accent} weight="fill" />
      </View>
      <KitText size="subhead" role="bodyBold" align="center" style={styles.title}>{title}</KitText>
      {body ? <KitText size="label" tone="text2" align="center" style={styles.body}>{body}</KitText> : null}
      {actionLabel && onAction ? <View style={styles.action}><Button variant="primary" label={actionLabel} onPress={onAction} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 16 },
  art: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 8 },
  body: { maxWidth: 280 },
  action: { marginTop: 8 },
});

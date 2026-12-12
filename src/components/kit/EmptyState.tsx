import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { Button } from './Button';
import type { Icon } from './icons';
import { KitText } from './KitText';

/** What a list shows when there is nothing in it yet: what it is for, and the one thing to do. */
export function EmptyState({ icon: IconC, title, body, actionLabel, onAction }: { icon: Icon; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={[styles.icon, { backgroundColor: colors.accentSoft, borderRadius: radius.pill }]}>
        <IconC size={32} color={colors.accent} weight="duotone" />
      </View>
      <KitText size="subhead" role="bodyBold" align="center">{title}</KitText>
      {body ? <KitText tone="muted" align="center">{body}</KitText> : null}
      {actionLabel && onAction ? <Button variant="secondary" label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 24 },
  icon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
});

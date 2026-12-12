import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

const InCard = createContext(false);
/** True inside a card, so nested parts can draw flat instead of as a second card. */
export const useInCard = () => useContext(InCard);

/**
 * Daily Log's .ds-card: the surface colour, radius 20, padding 16 and a soft shadow (plus a faint edge in dark mode).
 * Cards never go inside cards (rule 1): a card inside a card draws as a flat group and warns in development.
 * Group things inside a card with spacing or a <Divider />.
 */
export function Card({ title, right, children, onPress, label, style, testID }: { title?: string; right?: ReactNode; children: ReactNode; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const nested = useInCard();
  if (nested && __DEV__) console.warn('Card inside a Card: drawing it flat. Use a Divider or spacing instead.');
  const box: StyleProp<ViewStyle> = nested ? [styles.flat, style] : [styles.card, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1), style];
  const body = (
    <InCard.Provider value>
      {title || right ? (
        <View style={styles.head}>
          {title ? <KitText size="subhead" role="bodyBold" header style={styles.grow}>{title}</KitText> : <View style={styles.grow} />}
          {right}
        </View>
      ) : null}
      {children}
    </InCard.Provider>
  );
  if (onPress) return <Tappable testID={testID} label={label ?? title ?? ''} onPress={onPress} pressedStyle={{ backgroundColor: colors.surface2 }} style={box}>{body}</Tappable>;
  return <View testID={testID} style={box}>{body}</View>;
}

/** A thin line to split groups inside a card (Daily Log's .ds-divider). */
export function Divider() {
  const { colors } = useTheme();
  return <View accessible={false} style={[styles.divider, { backgroundColor: colors.line }]} />;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  flat: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  divider: { height: size.line, marginVertical: 12 },
});

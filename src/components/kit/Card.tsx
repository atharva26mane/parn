import { createContext, useContext, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/core';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

const InCard = createContext(false);
/** True inside a card, so nested parts can draw flat instead of as a second card. */
export const useInCard = () => useContext(InCard);

/**
 * A plain card. Cards never go inside cards: a card inside a card draws as a flat group
 * (and warns in development) so the rule holds even if a screen forgets it.
 */
export function Card({ title, children, tone = 'surface', onPress, label, style, testID }: { title?: string; children: ReactNode; tone?: 'surface' | 'soft'; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { colors, radius } = useTheme();
  const nested = useInCard();
  if (nested && __DEV__) console.warn('Card inside a Card: drawing it flat. Use a section or a list row instead.');
  const box: StyleProp<ViewStyle> = nested
    ? [{ gap: 12 }, style]
    : [{ backgroundColor: tone === 'soft' ? colors.accentSoft : colors.surface, borderRadius: radius.card, padding: 20, gap: 12 }, style];
  const body = (
    <InCard.Provider value>
      {title ? <KitText size="subhead" role="bodySemi" header>{title}</KitText> : null}
      {children}
    </InCard.Provider>
  );
  if (onPress) return <Tappable testID={testID} label={label ?? title ?? ''} onPress={onPress} pressScale={0.98} style={box}>{body}</Tappable>;
  return <View testID={testID} style={box}>{body}</View>;
}

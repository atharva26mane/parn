import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import type { FontRole, TextSize } from '../../theme/tokens';

/** Any colour role, for example text, text2, text3, accent, onAccent, bad, water. */
export type Tone = keyof Palette;

/** Text in the theme's font and colours. It wraps instead of cutting a label off (Daily Log rule 9). */
export function KitText({ size = 'body', role = 'body', tone = 'text', align, header, tabular, style, numberOfLines, children }: { size?: TextSize; role?: FontRole; tone?: Tone; align?: TextStyle['textAlign']; header?: boolean; tabular?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole={header ? 'header' : undefined} numberOfLines={numberOfLines} style={[theme.text(size, role), { color: theme.colors[tone], textAlign: align, flexShrink: 1 }, tabular ? { fontVariant: ['tabular-nums'] } : null, style]}>
      {children}
    </Text>
  );
}

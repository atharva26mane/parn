import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import type { FontRole, TextSize } from '../../theme/tokens';

export type Tone = Extract<keyof Palette, 'text' | 'muted' | 'accent' | 'onAccent' | 'onPrimary' | 'water' | 'warm' | 'success' | 'warning' | 'danger'>;

/** Text in the theme's fonts and colours. It wraps instead of cutting a label off. */
export function KitText({ size = 'body', role = 'body', tone = 'text', align, header, style, numberOfLines, children }: { size?: TextSize; role?: FontRole; tone?: Tone; align?: TextStyle['textAlign']; header?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole={header ? 'header' : undefined} numberOfLines={numberOfLines} style={[theme.text(size, role), { color: theme.colors[tone], textAlign: align, flexShrink: 1 }, style]}>
      {children}
    </Text>
  );
}

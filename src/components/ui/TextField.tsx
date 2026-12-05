import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../../theme';

type Props = Omit<TextInputProps, 'style'> & { label: string; error?: string };
/** Label above, blue focus ring, one-line error below (never colour alone). */
export function TextField({ label, error, onFocus, onBlur, ...rest }: Props) {
  const { colors, radius, font } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text style={{ color: colors.muted, fontSize: font('caption'), marginBottom: 6 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={{ minHeight: 52, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? colors.error : focused ? colors.primary : colors.border, backgroundColor: colors.surface, color: colors.text, fontSize: font('body') }}
        {...rest}
      />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: font('caption'), marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

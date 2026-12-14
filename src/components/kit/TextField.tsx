import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';

/**
 * Daily Log's .ds-field and .ds-input: the label above (never inside), a quiet filled box that turns the surface colour
 * with a theme-colour edge while typing, and help or an error under it. An error is said in words, not only in red.
 */
export function TextField({ label, value, onChangeText, placeholder, error, help, maxLength, multiline, keyboardType, testID, onSubmitEditing }: { label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; error?: string; help?: string; maxLength?: number; multiline?: boolean; testID?: string } & Pick<TextInputProps, 'keyboardType' | 'onSubmitEditing'>) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.bad : focused ? colors.accent : 'transparent';
  return (
    <View style={styles.wrap}>
      <KitText size="label" role="bodySemi" tone="text2">{label}</KitText>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error ?? help}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text3}
        maxLength={maxLength}
        multiline={multiline}
        keyboardType={keyboardType}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[theme.text('body'), styles.input, { color: colors.text, backgroundColor: focused ? colors.surface : colors.surface2, borderColor, borderRadius: radius.input, minHeight: multiline ? size.control * 2 : size.control }]}
      />
      {error || help || maxLength ? (
        <View style={styles.under}>
          {error ? <KitText size="caption" tone="bad" style={styles.grow}>{error}</KitText> : help ? <KitText size="caption" tone="text3" style={styles.grow}>{help}</KitText> : <View style={styles.grow} />}
          {maxLength ? <KitText size="caption" tone="text3" tabular>{`${value.length}/${maxLength}`}</KitText> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12 },
  under: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
});

/**
 * Daily Log Next's .r4-input: a small filled box that sits on the right of a settings row, text to the right.
 * The row's own title is its label, so it has no label above.
 */
export function InlineField({ label, value, onChangeText, onDone, placeholder, maxLength, testID }: { label: string; value: string; onChangeText: (v: string) => void; onDone?: () => void; placeholder?: string; maxLength?: number; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.text3}
      maxLength={maxLength}
      autoComplete="off"
      returnKeyType="done"
      onSubmitEditing={onDone}
      onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); onDone?.(); }}
      style={[theme.text('body'), inline.box, { color: colors.text, backgroundColor: focused ? colors.surface : colors.surface2, borderColor: focused ? colors.accent : 'transparent', borderRadius: radius.input, minHeight: size.control }]}
    />
  );
}

const inline = StyleSheet.create({
  box: { width: '45%', borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8, textAlign: 'right' },
});

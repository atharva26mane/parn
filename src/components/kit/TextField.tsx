import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import { KitText } from './KitText';

/** A labelled text box. The label sits above (never inside), and an error is said in words, not only in red. */
export function TextField({ label, value, onChangeText, placeholder, error, help, maxLength, multiline, keyboardType, testID, onSubmitEditing }: { label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; error?: string; help?: string; maxLength?: number; multiline?: boolean; testID?: string } & Pick<TextInputProps, 'keyboardType' | 'onSubmitEditing'>) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accent : colors.border;
  return (
    <View style={styles.wrap}>
      <KitText size="label" role="bodySemi">{label}</KitText>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error ?? help}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        maxLength={maxLength}
        multiline={multiline}
        keyboardType={keyboardType}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[theme.text('body'), styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor, borderRadius: radius.sm, minHeight: multiline ? TOUCH * 2 : TOUCH }]}
      />
      <View style={styles.under}>
        {error ? <KitText size="caption" tone="danger" style={styles.grow}>{error}</KitText> : help ? <KitText size="caption" tone="muted" style={styles.grow}>{help}</KitText> : <View style={styles.grow} />}
        {maxLength ? <KitText size="caption" tone="muted">{`${value.length}/${maxLength}`}</KitText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  input: { borderWidth: 2, paddingHorizontal: 16, paddingVertical: 12 },
  under: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
});

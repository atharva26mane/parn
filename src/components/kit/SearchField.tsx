import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { Glyph, MagnifyingGlass } from './icons';
import { Tappable } from './Tappable';

/**
 * Daily Log's .ds-search: a round (pill) input with a search icon in front and a clear button at the end
 * that shows only when there is text. Clearing keeps the keyboard on the field.
 */
export function SearchField({ label, value, defaultValue = '', onChange, placeholder, clearLabel = 'Clear', testID }: { label: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; placeholder?: string; clearLabel?: string; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [own, setOwn] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const v = value !== undefined ? value : own;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const set = (x: string) => {
    if (value === undefined) setOwn(x);
    onChange?.(x);
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.lead} pointerEvents="none">
        <MagnifyingGlass size={size.iconSm} color={colors.text3} />
      </View>
      <TextInput
        ref={input}
        testID={testID}
        accessibilityLabel={label}
        value={v}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor={colors.text3}
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[theme.text('body'), styles.input, { color: colors.text, backgroundColor: focused ? colors.surface : colors.surface2, borderColor: focused ? colors.accent : 'transparent', borderRadius: radius.pill }]}
      />
      {v ? (
        <View style={styles.clear}>
          <Tappable
            testID={testID ? `${testID}-clear` : undefined}
            label={clearLabel}
            hapticKind="none"
            onPress={() => {
              set('');
              input.current?.focus();
              haptic.tap();
            }}
            style={[styles.clearBtn, { borderRadius: radius.pill }]}
          >
            <Glyph name="close-circle" size={size.iconSm} color={colors.text3} weight="fill" />
          </Tappable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  lead: { position: 'absolute', left: 16, zIndex: 1 },
  input: { minHeight: size.control, borderWidth: 1, paddingLeft: 16 + size.iconSm + 8, paddingRight: size.tap, paddingVertical: 12 },
  clear: { position: 'absolute', right: 2 },
  clearBtn: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
});

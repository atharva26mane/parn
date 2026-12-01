import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';

/** A labelled text box with a hard length limit and a visible counter. */
export function TextField({ label, value, onChangeText, max, placeholder, multiline }: { label: string; value: string; onChangeText: (v: string) => void; max: number; placeholder?: string; multiline?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.wrap}>
      <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        maxLength={max}
        multiline={multiline}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.muted}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm, minHeight: multiline ? 120 : 48, backgroundColor: theme.colors.surface }]}
      />
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption'), alignSelf: 'flex-end' }}>{t('log.counter', { n: [...value].length, max })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 6 }, input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 } });

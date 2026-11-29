import { StyleSheet, TextInput } from 'react-native';
import { useTheme } from '../theme';
export function SearchBar({ value, onChangeText, placeholder }: { value: string; onChangeText: (value: string) => void; placeholder: string }) { const theme = useTheme(); return <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={theme.colors.muted} accessibilityLabel={placeholder} style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface, fontSize: theme.font('body'), borderRadius: theme.radius.sm }]} />; }
const styles = StyleSheet.create({ input: { minHeight: 44, borderWidth: 1, paddingHorizontal: 12 } });

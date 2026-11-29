import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
export function HistoryScreen() { const { t } = useTranslation(); const theme = useTheme(); return <View style={[styles.root, { backgroundColor: theme.colors.background }]}><Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{t('history.title')}</Text><Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('history.empty')}</Text></View>; }
const styles = StyleSheet.create({ root: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 } });

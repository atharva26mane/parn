import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { countLiveLogs, getDb } from '../db';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { SyncDot } from '../components/SyncDot';
import { useTheme } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
type Props = { name: string; userId: string; restoreFailed: boolean };
export function HomeScreen({ name, userId, restoreFailed }: Props) { const { t } = useTranslation(); const theme = useTheme(); const insets = useSafeAreaInsets(); const [count, setCount] = useState(0); const [status, setStatus] = useState<SyncStatus>({ pending: 0, lastSyncAt: null }); const [error, setError] = useState<string | null>(null); const refresh = useCallback(async () => { const db = await getDb(); setCount(await countLiveLogs(db, userId)); setStatus(await getSyncStatus(db, userId)); }, [userId]); const sync = useCallback(async () => { const db = await getDb(); const result = await syncNow(db, supabaseRemote, userId); setError(result.ok ? null : result.error); await refresh(); }, [refresh, userId]); useEffect(() => { void Promise.resolve().then(sync); }, [sync]); return <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}><View style={styles.header}><Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), flex: 1 }}>{t('home.hello', { name })}</Text><SyncDot status={status} /></View>{restoreFailed ? <Text style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('home.restoreFailed')}</Text> : null}<Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('home.savedItems', { count })}</Text><Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('home.pending', { count: status.pending })}</Text>{error ? <Text style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('home.syncError', { message: error })}</Text> : null}</ScrollView>; }
const styles = StyleSheet.create({ container: { flexGrow: 1, padding: 24, gap: 16 }, header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 } });

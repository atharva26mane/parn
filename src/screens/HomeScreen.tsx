// TEMPORARY debug screen for task 02. Remove before finishing.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { addLog, countLiveLogs, getDb } from '../db';
import { signOut } from '../lib/auth';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';

type Props = { name: string; userId: string; restoreFailed: boolean; onBeforeSignOut: () => void };

export function HomeScreen({ name, userId, restoreFailed, onBeforeSignOut }: Props) {
  const { t } = useTranslation();
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState<SyncStatus>({ pending: 0, lastSyncAt: null });
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const db = await getDb();
    setCount(await countLiveLogs(db, userId));
    setStatus(await getSyncStatus(db, userId));
  }, [userId]);

  const sync = useCallback(async () => {
    const db = await getDb();
    const res = await syncNow(db, supabaseRemote, userId);
    setError(res.ok ? null : res.error);
    await refresh();
  }, [userId, refresh]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => (active ? sync() : undefined));
    return () => {
      active = false;
    };
  }, [sync]);

  const onAdd = async () => {
    const db = await getDb();
    await addLog(db, userId, { drinkType: 'water', amountMl: 250 });
    await refresh(); // shows the waiting count right away, even offline
    void sync();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.hello} accessibilityRole="header">
        {t('home.hello', { name })}
      </Text>
      {restoreFailed ? <Text style={styles.body}>{t('home.restoreFailed')}</Text> : null}
      <Text style={styles.body}>{t('home.savedItems', { count })}</Text>
      <Text style={styles.body}>{t('home.pending', { count: status.pending })}</Text>
      <Text style={styles.body}>
        {t('home.lastSync', { time: status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : t('home.never') })}
      </Text>
      {error ? <Text style={styles.body}>{t('home.syncError', { message: error })}</Text> : null}
      <Pressable
        onPress={() => void onAdd()}
        accessibilityRole="button"
        accessibilityLabel={t('home.addTestItem')}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{t('home.addTestItem')}</Text>
      </Pressable>
      <Pressable
        onPress={() => void sync()}
        accessibilityRole="button"
        accessibilityLabel={t('home.syncNow')}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{t('home.syncNow')}</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          onBeforeSignOut();
          void signOut();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('home.signOut')}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{t('home.signOut')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
  hello: { fontSize: 26, fontWeight: '700' },
  body: { fontSize: 16 },
  primary: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: '#1A73E8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  secondary: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1A73E8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  secondaryText: { color: '#1A73E8', fontSize: 16, textAlign: 'center' },
});

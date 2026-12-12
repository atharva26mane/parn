import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { syncNeedsAttention } from '../sync/attention';
import { type SyncStatus } from '../sync/engine';
import { useTheme } from '../theme/core';

/**
 * Home's Waiting label. It shows only when logs saved on this phone have not reached the account for over 30 minutes
 * (see syncNeedsAttention). Tapping it explains what is waiting. When everything is fine, nothing shows.
 */
export function SyncDot({ status, now }: { status: SyncStatus; now: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [shown, setShown] = useState(false);
  if (!syncNeedsAttention(status, now)) return null;
  const label = t('sync.waiting');
  const time = status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : t('home.never');
  return (
    <View>
      <Pressable onPress={() => setShown((v) => !v)} accessibilityRole="button" accessibilityLabel={t('sync.status', { status: label })} style={styles.button} testID="sync-waiting">
        <View style={[styles.dot, { backgroundColor: theme.colors.warning }]} />
        <Text style={{ color: theme.colors.text, fontSize: theme.font('caption') }}>{label}</Text>
      </Pressable>
      {shown ? (
        <Text accessibilityLiveRegion="polite" style={[styles.message, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('caption') }]}>
          {t('sync.explain', { count: status.pending, time })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  message: { position: 'absolute', right: 0, top: 44, width: 240, padding: 12, borderWidth: 1, borderRadius: 12, zIndex: 2 },
});

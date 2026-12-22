import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { syncNeedsAttention } from '../sync/attention';
import { type SyncStatus } from '../sync/engine';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { KitText, Tappable } from './kit';

/**
 * Home's Waiting label. It shows only when logs saved on this phone have not reached the account for over 30 minutes
 * (see syncNeedsAttention). Tapping it explains what is waiting. When everything is fine, nothing shows.
 */
export function SyncDot({ status, now }: { status: SyncStatus; now: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [shown, setShown] = useState(false);
  if (!syncNeedsAttention(status, now)) return null;
  const label = t('sync.waiting');
  const time = status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : t('home.never');
  return (
    <View>
      <Tappable onPress={() => setShown((v) => !v)} label={t('sync.status', { status: label })} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.button, { borderRadius: radius.pill }]} testID="sync-waiting">
        <View style={[styles.dot, { backgroundColor: colors.warn, borderRadius: radius.pill }]} />
        <KitText size="label" role="bodySemi" tone="text2">{label}</KitText>
      </Tappable>
      {shown ? (
        <View accessibilityLiveRegion="polite" style={[styles.message, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.md }, theme.shadow(2)]}>
          <KitText size="caption" role="bodyMedium" tone="text2">{t('sync.explain', { count: status.pending, time })}</KitText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: size.tap, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  dot: { width: size.dot, height: size.dot },
  message: { position: 'absolute', right: 0, top: size.tap + 4, width: 240, padding: 12, borderWidth: size.line, zIndex: 2 },
});

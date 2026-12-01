import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UNDO_MS } from '../lib/water';
import { undoLogged, type LoggedItem } from '../lib/dailyActions';
import { useTheme } from '../theme';

/** "Food logged. Undo" for 5 seconds, for food, supplement, note and to-do. Undo is a soft delete. */
export function LogUndoToast({ item, userId, onDone }: { item: LoggedItem; userId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<'open' | 'undone'>('open');

  useEffect(() => {
    const timer = setTimeout(onDone, status === 'open' ? UNDO_MS : 2000);
    return () => clearTimeout(timer);
  }, [status, onDone]);

  async function undo() {
    try {
      await undoLogged(userId, item);
      setStatus('undone');
    } catch {
      setStatus('open');
    }
  }

  const deleted = item.action === 'deleted';
  const what = deleted ? t('log.deleted') : t(`log.toast.${item.kind}`);
  return (
    <View accessibilityLiveRegion="polite" style={[styles.wrap, { bottom: insets.bottom + 80, backgroundColor: theme.colors.text, borderRadius: theme.radius.md }]}>
      {status === 'undone' ? (
        <Text style={[styles.text, { color: theme.colors.background, fontSize: theme.font('body') }]}>{t(deleted ? 'log.restored' : 'log.undone')}</Text>
      ) : (
        <>
          <Text style={[styles.text, { color: theme.colors.background, fontSize: theme.font('body'), flex: 1 }]}>{what}</Text>
          <Pressable onPress={undo} accessibilityRole="button" accessibilityLabel={t('log.undoLabel', { what })} style={styles.undo}>
            <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('water.undo')}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  text: { fontWeight: '600' },
  undo: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
});

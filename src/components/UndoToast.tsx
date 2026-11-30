import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { removeWater } from '../lib/waterActions';
import { UNDO_MS } from '../lib/water';

type Props = { logId: string; userId: string; ml: number; slowDown: boolean; onDone: () => void };

/** Shows "Logged 250 ml. Undo" for 5 seconds. After that the undo is not offered. */
export function UndoToast({ logId, userId, ml, slowDown, onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<'open' | 'undone'>('open');

  useEffect(() => {
    if (status !== 'open') return;
    const timer = setTimeout(onDone, UNDO_MS);
    return () => clearTimeout(timer);
  }, [status, onDone]);

  useEffect(() => {
    if (status !== 'undone') return;
    const timer = setTimeout(onDone, 2000);
    return () => clearTimeout(timer);
  }, [status, onDone]);

  async function undo() {
    try {
      await removeWater(userId, logId);
      setStatus('undone');
    } catch {
      setStatus('open');
    }
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { bottom: insets.bottom + 80, backgroundColor: theme.colors.text, borderRadius: theme.radius.md }]}
    >
      {status === 'undone' ? (
        <Text style={[styles.text, { color: theme.colors.background, fontSize: theme.font('body') }]}>{t('water.undone')}</Text>
      ) : (
        <>
          <View style={styles.textBlock}>
            <Text style={[styles.text, { color: theme.colors.background, fontSize: theme.font('body') }]}>{t('water.logged', { ml })}</Text>
            {slowDown ? <Text style={[styles.text, { color: theme.colors.background, fontSize: theme.font('caption') }]}>{t('water.slowDown')}</Text> : null}
          </View>
          <Pressable onPress={undo} accessibilityRole="button" accessibilityLabel={t('water.undoLabel', { ml })} style={styles.undo}>
            <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('water.undo')}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  textBlock: { flex: 1, gap: 4 },
  text: { fontWeight: '600' },
  undo: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
});

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { keepApart, removeWater } from '../lib/waterActions';
import { UNDO_MS } from '../lib/water';
import { KitText, Tappable } from './kit';

type Props = { logId: string; userId: string; ml: number; slowDown: boolean; onDone: () => void; bottle?: 'ask' | 'apart' | null };

/**
 * Daily Log Next's .ds-toast look (the kit Toast): a dark pill above the tab bar, 14 px semibold, actions bold in accentSoft.
 * Shows "Logged 250 ml. Undo" for 5 seconds. After that the undo is not offered. Quick water while a bottle is
 * open says it counted in the bottle and offers "Keep it apart" once per bottle (Daily Log Next PR 40).
 */
export function UndoToast({ logId, userId, ml, slowDown, onDone, bottle }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<'open' | 'undone' | 'apart'>('open');

  useEffect(() => {
    if (status !== 'open') return;
    const timer = setTimeout(onDone, UNDO_MS);
    return () => clearTimeout(timer);
  }, [status, onDone]);

  useEffect(() => {
    if (status === 'open') return;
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

  async function apart() {
    try {
      await keepApart(userId, logId);
      setStatus('apart');
    } catch {
      setStatus('open');
    }
  }

  const line = bottle === 'ask' ? t('waterScreen.bottle.countedIn', { ml }) : bottle === 'apart' ? t('waterScreen.bottle.addedApart', { ml }) : t('water.logged', { ml });
  const open = status === 'open';
  return (
    <Animated.View
      entering={animate ? FadeInDown.duration(motion.base) : FadeIn.duration(motion.base)}
      exiting={animate ? FadeOutDown.duration(motion.base) : FadeOut.duration(motion.base)}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: insets.bottom + size.tabBar + 24 }]}
    >
      <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: colors.text, borderRadius: radius.pill, paddingRight: open ? 8 : 16 }, theme.shadow(2)]}>
        {!open ? (
          <KitText size="label" role="bodySemi" tone="bg" style={styles.grow}>{status === 'apart' ? t('waterScreen.bottle.keptApart') : t('water.undone')}</KitText>
        ) : (
          <>
            <View style={styles.grow}>
              <KitText size="label" role="bodySemi" tone="bg">{line}</KitText>
              {slowDown ? <KitText size="caption" role="bodyMedium" tone="bg">{t('water.slowDown')}</KitText> : null}
            </View>
            {bottle === 'ask' ? (
              <Tappable label={t('waterScreen.bottle.keepApart')} onPress={() => void apart()} pressedStyle={{ backgroundColor: colors.text2 }} style={[styles.action, { borderRadius: radius.pill }]} testID="undo-keep-apart">
                <KitText size="label" role="bodyBold" tone="accentSoft">{t('waterScreen.bottle.keepApart')}</KitText>
              </Tappable>
            ) : null}
            <Tappable label={t('water.undoLabel', { ml })} onPress={() => void undo()} pressedStyle={{ backgroundColor: colors.text2 }} style={[styles.action, { borderRadius: radius.pill }]} testID="undo-toast-undo">
              <KitText size="label" role="bodyBold" tone="accentSoft">{t('water.undo')}</KitText>
            </Tappable>
          </>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 8, minHeight: size.control },
  grow: { flexShrink: 1 },
  action: { paddingHorizontal: 16, justifyContent: 'center' },
});

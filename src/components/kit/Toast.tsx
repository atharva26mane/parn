import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Every log can be undone for 5 seconds. */
export const TOAST_MS = 5000;

export type ToastInput = { message: string; actionLabel?: string; onAction?: () => void; kind?: 'info' | 'success' | 'warning' };
type ToastItem = ToastInput & { id: number };
const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

/** Daily Log's .ds-toast: one message at a time, a dark pill above the tab bar, with an optional action such as Undo. */
export function ToastProvider({ children, bottomOffset = 88 }: { children: ReactNode; bottomOffset?: number }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((t: ToastInput) => {
    if (timer.current) clearTimeout(timer.current);
    const next = { ...t, id: Date.now() };
    setItem(next);
    if (t.kind === 'success') haptic.success(); else if (t.kind === 'warning') haptic.warn();
    AccessibilityInfo.announceForAccessibility(t.message);
    timer.current = setTimeout(() => setItem((cur) => (cur?.id === next.id ? null : cur)), TOAST_MS);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {item ? <ToastView key={item.id} item={item} bottomOffset={bottomOffset} onDone={() => setItem(null)} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ item, bottomOffset, onDone }: { item: ToastItem; bottomOffset: number; onDone: () => void }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={animate ? FadeInDown.duration(motion.base) : FadeIn.duration(motion.base)} exiting={animate ? FadeOutDown.duration(motion.base) : FadeOut.duration(motion.base)} pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + bottomOffset }]}>
      <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: colors.text, borderRadius: radius.pill, paddingRight: item.actionLabel ? 8 : 16 }, theme.shadow(2)]}>
        <KitText size="label" role="bodySemi" tone="bg" style={styles.grow}>{item.message}</KitText>
        {item.actionLabel && item.onAction ? (
          <Tappable label={item.actionLabel} onPress={() => { item.onAction?.(); onDone(); }} pressedStyle={{ backgroundColor: colors.text2 }} style={[styles.action, { borderRadius: radius.pill }]}>
            <KitText size="label" role="bodyBold" tone="accentSoft">{item.actionLabel}</KitText>
          </Tappable>
        ) : null}
      </View>
    </Animated.View>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error('Toast provider missing');
  return show;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 8, minHeight: size.control },
  grow: { flexShrink: 1 },
  action: { paddingHorizontal: 16, justifyContent: 'center' },
});

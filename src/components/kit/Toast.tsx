import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Every log can be undone for 5 seconds: a toast with an action (Undo) stays 5 s. */
export const TOAST_MS = motion.toastActionMs;
/** DLN: a toast without an action stays 2.6 s, one with an action 5 s. */
export function toastDuration(t: { actionLabel?: string; onAction?: () => void }): number {
  return t.actionLabel && t.onAction ? motion.toastActionMs : motion.toastMs;
}

/** DLN's toast in: rise 12 px and grow from 0.98 over 220 ms ease-spring. With motion off, a fade. */
function toastEnter(animate: boolean) {
  return () => {
    'worklet';
    const cfg = { duration: motion.toastIn, easing: motion.easeSpring };
    if (!animate) return { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1, { duration: motion.toastIn }) } };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 12 }, { scale: 0.98 }] },
      animations: { opacity: withTiming(1, cfg), transform: [{ translateY: withTiming(0, cfg) }, { scale: withTiming(1, cfg) }] },
    };
  };
}
/** DLN's toast out: fall 8 px and fade over 160 ms. With motion off, a fade. */
function toastExit(animate: boolean) {
  return () => {
    'worklet';
    const cfg = { duration: motion.toastOut };
    if (!animate) return { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, cfg) } };
    return {
      initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
      animations: { opacity: withTiming(0, cfg), transform: [{ translateY: withTiming(8, cfg) }] },
    };
  };
}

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
    timer.current = setTimeout(() => setItem((cur) => (cur?.id === next.id ? null : cur)), toastDuration(t));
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
    <Animated.View entering={toastEnter(animate)} exiting={toastExit(animate)} pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + bottomOffset }]}>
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

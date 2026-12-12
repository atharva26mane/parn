import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { useMotionEnabled } from '../../theme/motion';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Every log can be undone for 5 seconds. */
export const TOAST_MS = 5000;

export type ToastInput = { message: string; actionLabel?: string; onAction?: () => void; kind?: 'info' | 'success' | 'warning' };
type ToastItem = ToastInput & { id: number };
const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

/** Shows one message at a time above the tab bar, with an optional action such as Undo. */
export function ToastProvider({ children, bottomOffset = 88 }: { children: ReactNode; bottomOffset?: number }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((t: ToastInput) => {
    if (timer.current) clearTimeout(timer.current);
    const next = { ...t, id: Date.now() };
    setItem(next);
    if (t.kind === 'success') haptic.success(); else if (t.kind === 'warning') haptic.warning();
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
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={animate ? FadeInDown : undefined} exiting={animate ? FadeOutDown : undefined} pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + bottomOffset }]}>
      <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: colors.primary, borderRadius: radius.md }]}>
        <KitText tone="onPrimary" style={styles.grow}>{item.message}</KitText>
        {item.actionLabel && item.onAction ? (
          <Tappable label={item.actionLabel} onPress={() => { item.onAction?.(); onDone(); }} style={styles.action}>
            <KitText role="bodyBold" tone="onPrimary">{item.actionLabel}</KitText>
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
  wrap: { position: 'absolute', left: 16, right: 16 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 8, paddingVertical: 8, minHeight: 56 },
  grow: { flex: 1 },
  action: { paddingHorizontal: 12, justifyContent: 'center' },
});

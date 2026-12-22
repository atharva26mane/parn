// The full-screen lock pad, as in Daily Log. Four jobs:
//   unlock: open the app with the PIN (or "Forgot PIN?": remove the lock and sign out, only when everything is saved)
//   set: choose a PIN and type it again
//   off: type the PIN to turn the lock off
//   change: type the PIN, then choose a new one and type it again
// Wrong tries and waits follow src/logic/pinLock.ts and survive a restart.
import { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, KitText, Tappable } from '../components/kit';
import { haptic } from '../lib/haptics';
import { useTheme, type Palette } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { PIN_LENGTH } from '../logic/pinLock';
import { checkPin, clearPin, savePin, waitLeft } from './pinStore';
import { PinPad } from './PinPad';

export type LockMode = 'unlock' | 'set' | 'off' | 'change';
type Step = 'enter' | 'old' | 'new1' | 'new2';

type Props = {
  mode: LockMode;
  userId: string;
  /** Called when the job is done: unlocked, PIN saved, lock turned off. */
  onDone: () => void;
  /** Not for unlock. */
  onCancel?: () => void;
  /** Unlock only. Resolves false when not everything is saved yet (nothing is removed then). */
  onForgot?: () => Promise<boolean>;
  /** For tests. */
  clock?: () => number;
};

/** m:ss, for the wait. */
export function waitText(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function LockScreen({ mode, userId, onDone, onCancel, onForgot, clock = Date.now }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
  const animate = useMotionEnabled();
  // The lock screen is the dark ink colour in light mode and stays dark in dark mode.
  const ink: keyof Palette = theme.dark ? 'bg' : 'text';
  const paper: keyof Palette = theme.dark ? 'text' : 'bg';

  const [step, setStep] = useState<Step>(mode === 'unlock' ? 'enter' : mode === 'set' ? 'new1' : 'old');
  const [value, setValue] = useState('');
  const [first, setFirst] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(clock);
  const [shake, setShake] = useState(0);
  const [forgot, setForgot] = useState<{ open: boolean; busy: boolean; error: string }>({ open: false, busy: false, error: '' });
  const busyRef = useRef(false);

  const checking = step === 'enter' || step === 'old';
  const left = checking ? Math.max(0, until - now) : 0;

  // A wait saved from before (even before a restart) shows at once.
  useEffect(() => {
    if (mode === 'set') return;
    let active = true;
    void waitLeft(userId, clock()).then((ms) => { if (active && ms > 0) { setUntil(clock() + ms); setNow(clock()); } });
    return () => { active = false; };
  }, [clock, mode, userId]);

  // The countdown ticks once a second while there is a wait.
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => {
      const n = clock();
      setNow(n);
      if (n >= until) { setUntil(0); setMessage(t('lock.canTry')); }
    }, 1000);
    return () => clearInterval(id);
  }, [clock, t, until]);

  function wrong(text: string) {
    haptic.warn();
    setShake((n) => n + 1);
    setValue('');
    setMessage(text);
  }

  async function submit(pin: string) {
    if (checking) {
      const r = await checkPin(userId, pin, clock());
      if (r.result === 'ok') {
        setValue('');
        setMessage('');
        if (step === 'enter') { haptic.success(); onDone(); return; }
        if (mode === 'off') { await clearPin(userId); haptic.success(); onDone(); return; }
        setStep('new1');
        return;
      }
      if (r.result === 'wait') { setUntil(r.until); setNow(clock()); wrong(''); return; }
      wrong(t('lock.wrong', { count: r.left }));
      return;
    }
    if (step === 'new1') { setFirst(pin); setValue(''); setMessage(''); setStep('new2'); haptic.tick(); return; }
    if (pin !== first) { setFirst(''); setStep('new1'); wrong(t('lock.mismatch')); return; }
    await savePin(userId, pin);
    haptic.success();
    onDone();
  }

  function onChange(next: string) {
    if (busyRef.current || left > 0) return;
    setValue(next);
    if (next) setMessage('');
    if (next.length < PIN_LENGTH) return;
    busyRef.current = true;
    setBusy(true);
    void submit(next).finally(() => { busyRef.current = false; setBusy(false); });
  }

  async function confirmForgot() {
    if (!onForgot) return;
    setForgot({ open: true, busy: true, error: '' });
    const ok = await onForgot().catch(() => false);
    if (!ok) { haptic.warn(); setForgot({ open: true, busy: false, error: t('lock.forgot.offline') }); }
  }

  const title =
    step === 'enter' ? t('lock.title.enter')
    : step === 'old' ? t(mode === 'off' ? 'lock.title.off' : 'lock.title.old')
    : step === 'new2' ? t(mode === 'change' ? 'lock.title.newAgain' : 'lock.title.again')
    : mode === 'change' ? t('lock.title.newPin') : t('lock.title.choose');
  const shown = left > 0 ? t('lock.wait', { time: waitText(left) }) : message;
  const enter = animate ? FadeInDown.duration(motion.slow) : FadeIn.duration(motion.base);

  return (
    <Modal visible transparent={false} statusBarTranslucent animationType={animate ? 'fade' : 'none'} onRequestClose={() => { if (mode !== 'unlock') onCancel?.(); }}>
      <View testID="lock-screen" style={[styles.root, { backgroundColor: colors[ink], paddingTop: insets.top + 96, paddingBottom: insets.bottom + 24 }]}>
        {forgot.open ? (
          <Animated.View entering={enter} style={[styles.panel, { backgroundColor: colors.surface, borderRadius: radius.card }]}>
            <KitText size="title" role="display" header>{t('lock.forgot.title')}</KitText>
            <KitText>{t('lock.forgot.text')}</KitText>
            {forgot.error ? <View accessibilityLiveRegion="polite"><KitText role="bodyBold" tone="bad">{forgot.error}</KitText></View> : null}
            <Button variant="danger" full label={t('lock.forgot.confirm')} loading={forgot.busy} onPress={() => void confirmForgot()} testID="lock-forgot-confirm" />
            <Button variant="secondary" full label={t('lock.cancel')} disabled={forgot.busy} onPress={() => setForgot({ open: false, busy: false, error: '' })} />
          </Animated.View>
        ) : (
          <>
            <KitText size="title" role="displayBold" tone={paper} align="center" header>{title}</KitText>
            <View accessibilityLiveRegion="polite" style={styles.message}>
              <KitText role="bodySemi" tone={paper} align="center">{shown}</KitText>
            </View>
            <PinPad value={value} onChange={onChange} disabled={busy || left > 0} shake={shake} paper={paper} />
            {mode === 'unlock' ? (
              <Tappable label={t('lock.forgot.link')} onPress={() => setForgot({ open: true, busy: false, error: '' })} style={styles.link} testID="lock-forgot">
                <KitText role="bodyBold" tone={paper} style={styles.underline}>{t('lock.forgot.link')}</KitText>
              </Tappable>
            ) : (
              <Tappable label={t('lock.cancel')} onPress={() => onCancel?.()} style={styles.link} testID="lock-cancel">
                <KitText role="bodyBold" tone={paper} style={styles.underline}>{t('lock.cancel')}</KitText>
              </Tappable>
            )}
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  message: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  link: { paddingHorizontal: 16, paddingVertical: 12, marginTop: 8 },
  underline: { textDecorationLine: 'underline' },
  panel: { alignSelf: 'stretch', padding: 20, gap: 12, marginTop: 96 },
});

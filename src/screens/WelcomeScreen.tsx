import { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { withTiming } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { todayKey } from '../checkin/logic';
import { finishCheckIn, getDb, getProfile, saveAnswer, skipCheckIn } from '../db';
import { getLastAnsweredSleep, getSleepRecord } from '../db/wellbeing';
import { Button, Icons, KitText, MoodPicker, Tappable } from '../components/kit';
import { saveOps, type Saved } from '../home/saveCards';
import { lineOfDay } from '../home/prefs';
import { haptic } from '../lib/haptics';
import { emitWaterChanged } from '../lib/waterEvents';
import { emitDayChanged } from '../lib/dayEvents';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { hoursBetween, nowDayMin, pickDefaults } from '../dln/welcome/core';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { motion as motionTokens, useMotionEnabled, usePop } from '../theme/motion';
import { ProgressDot } from '../checkin/Lift';
import type { Invoke } from '../ai/client';
import { askWelcomeLine } from '../welcome/aiLine';
import i18n from '../i18n';
import { DONE_MS, helloKind, sleptText, summaryText } from '../welcome/rules';

type Step = 1 | 2 | 3;
/** The sun on the first step: Daily Log Next draws it 200 wide on a phone. */
const SUN = 200;
/** Step dots: 8 px, the current one 24 px (DLN .mw-dot). */
const DOT = 8;
const DOT_ON = 24;
type Props = {
  visible: boolean;
  userId: string;
  name: string;
  /** 2 when opened from Home's "Log last night's sleep" card: it starts at the sleep face, with no Back to the message. */
  startAt?: Step;
  onClose: () => void;
  /** After Save: what was saved, so the app can offer the 5-second undo once this screen has closed. */
  onSaved?: (saved: Saved[], dayKey: string) => void;
  /** The AI call for the line of the day (with AI help on); the app's own AI function when left out. */
  invoke?: Invoke;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const toDate = (hhmm: string) => {
  const d = new Date();
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};
const fromDate = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** How far a step slides in (DLN .mw-step: ±24 px over 380 ms ease-out). */
const SLIDE = 24;

/** DLN mw-in / mw-back: the new step fades in from 24 px right (Next) or left (Back). A plain fade with motion off. */
function stepIn(dir: 1 | -1, animate: boolean) {
  const dx = animate ? dir * SLIDE : 0;
  return () => {
    'worklet';
    const timing = { duration: motionTokens.slow, easing: motionTokens.ease };
    return {
      initialValues: { opacity: 0, transform: [{ translateX: dx }] },
      animations: { opacity: withTiming(1, timing), transform: [{ translateX: withTiming(0, timing) }] },
    };
  };
}

/** DLN mw-pop: the Saved block grows from 0.9 and fades in, 380 ms ease-spring. A plain fade with motion off. */
function doneIn(animate: boolean) {
  const from = animate ? 0.9 : 1;
  return () => {
    'worklet';
    const timing = { duration: motionTokens.slow, easing: animate ? motionTokens.easeSpring : motionTokens.ease };
    return {
      initialValues: { opacity: 0, transform: [{ scale: from }] },
      animations: { opacity: withTiming(1, timing), transform: [{ scale: withTiming(1, timing) }] },
    };
  };
}

/**
 * Daily Log Next's morning welcome: three steps (the day's message, how you slept, bedtime and wake time) and a
 * Saved screen that closes by itself. Sleep is saved as a real record on the wake day, so the water plan starts
 * from the wake time. Skip writes a skipped day, so it is not asked again today.
 */
export function WelcomeScreen(props: Props) {
  if (!props.visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <Welcome {...props} />
    </Modal>
  );
}

type Loaded = { key: string; first: string; line: string };

function Welcome({ userId, name, startAt = 1, onClose, onSaved, invoke }: Props) {
  const { t } = useTranslation();
  const { colors, radius, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const moving = useMotionEnabled();
  const [data, setData] = useState<Loaded | null>(null);
  const [step, setStep] = useState<Step>(startAt);
  const [back, setBack] = useState(false);
  const [quality, setQuality] = useState(3);
  const [bed, setBed] = useState(PLAN_DEFAULT_SLEEP);
  const [wake, setWake] = useState(PLAN_DEFAULT_WAKE);
  const [picker, setPicker] = useState<'bed' | 'wake' | null>(null);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The AI line swaps in only while the first step is still showing (DLN welcome.messageAsync).
  const stepRef = useRef<Step>(startAt);
  const doneRef = useRef(false);
  const badgePop = usePop(done !== null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const now = new Date();
      const key = todayKey(now);
      const db = await getDb();
      const [profile, today, last] = await Promise.all([getProfile(db, userId), getSleepRecord(db, userId, key), getLastAnsweredSleep(db, userId, key)]);
      const lines = t('welcome.lines', { returnObjects: true }) as string[];
      const count = Array.isArray(lines) ? lines.length : 0;
      const index = await lineOfDay(db, userId, key, count);
      if (!live) return;
      const answered = today && !today.skipped ? today : null;
      // Daily Log Next's pre-fill: the wake time that has already passed and is closest to now; bedtime from last night unless it was a one-off.
      const def = pickDefaults({ usual: { wake: profile?.wake_time ?? PLAN_DEFAULT_WAKE, bed: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP }, yesterday: last ? { bed: last.bed, wake: last.wake } : null, now: nowDayMin(now) });
      setBed(answered?.bed ?? def.bed ?? PLAN_DEFAULT_SLEEP);
      setWake(answered?.wake ?? def.wake ?? PLAN_DEFAULT_WAKE);
      setQuality(answered?.quality ?? 3);
      setData({ key, first: firstName(profile?.name || name), line: count ? (lines[index] ?? '') : '' });
      const ai = await askWelcomeLine(db, userId, now, i18n.language, invoke).catch(() => null);
      if (live && ai && stepRef.current === 1 && !doneRef.current) setData((d) => (d ? { ...d, line: ai } : d));
    })();
    return () => {
      live = false;
      clearTimeout(closeTimer.current);
    };
  }, [userId, name, t, invoke]);

  if (!data) return <View style={[styles.root, { backgroundColor: colors.bg }]} />;

  const go = (n: Step) => {
    setBack(n < step);
    setStep(n);
    stepRef.current = n;
    if (n === 3) setErr('');
  };

  const skip = async () => {
    if (done !== null || busy) return;
    const db = await getDb();
    await skipCheckIn(db, userId, data.key);
    // A skipped morning still leaves a sleep record, so History can show the day was skipped.
    const sleep = await getSleepRecord(db, userId, data.key);
    if (!sleep) await saveOps(userId, [{ table: 'sleep', dayKey: data.key, bed: null, wake: null, quality: null, skipped: true, src: 'welcome' }]);
    emitWaterChanged();
    emitDayChanged();
    onClose();
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const saved = await saveOps(userId, [{ table: 'sleep', dayKey: data.key, bed, wake, quality, skipped: false, src: 'welcome' }]);
      const db = await getDb();
      // The synced check-in keeps the same answer as a 0 to 10 score, and the welcome is done for today.
      await saveAnswer(db, userId, data.key, { sleep_quality: Math.round((quality - 1) * 2.5) });
      await finishCheckIn(db, userId, data.key);
      emitWaterChanged();
      emitDayChanged();
      haptic.success();
      doneRef.current = true;
      setDone(summaryText({ skipped: false, quality, hours: hoursBetween(bed, wake), wake }, t));
      closeTimer.current = setTimeout(() => {
        onClose();
        onSaved?.(saved, data.key);
      }, DONE_MS);
    } catch {
      setErr(t('welcome.saveError'));
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  const greetings = [t('checkin.greet.morning'), t('checkin.greet.afternoon'), t('checkin.greet.evening')];
  const kind = helloKind(data.line, greetings, new Date());
  const hello = kind === 'hi' ? (data.first ? t('welcome.hi', { name: data.first }) : t('welcome.hello')) : data.first ? `${t(`checkin.greet.${kind}`)}, ${data.first}` : t(`checkin.greet.${kind}`);
  const hours = sleptText(bed, wake);
  const labels = t('mood.labels', { returnObjects: true }) as string[];
  const enter = stepIn(back ? -1 : 1, moving);
  const field = [styles.field, { backgroundColor: colors.surface2, borderRadius: radius.input }];

  const timeField = (which: 'bed' | 'wake') => {
    const value = which === 'bed' ? bed : wake;
    const label = t(which === 'bed' ? 'welcome.bed' : 'welcome.wakeTime');
    return (
      <View style={styles.grow}>
        <KitText size="label" role="bodySemi" tone="text2">{label}</KitText>
        <Tappable label={`${label}: ${value}`} onPress={() => setPicker(which)} pressedStyle={{ backgroundColor: colors.surfacePress }} style={field} testID={`welcome-${which}`}>
          <KitText tabular style={styles.grow}>{value}</KitText>
          <Icons.ClockIcon color={colors.text2} size={size.iconSm} />
        </Tappable>
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]} testID="welcome">
      <View style={styles.top}>
        <View style={styles.dots} accessible accessibilityLabel={t('welcome.stepOf', { n: step, total: 3 })}>
          {[1, 2, 3].map((n) => (
            <ProgressDot key={n} on={n === step} width={DOT} onWidth={DOT_ON} height={DOT} radius={radius.pill} color={n === step ? colors.accent : colors.line} />
          ))}
        </View>
        {done === null ? <Button variant="ghost" small label={t('welcome.skip')} onPress={() => void skip()} testID="welcome-skip" /> : null}
      </View>

      {done !== null ? (
        <Animated.View entering={doneIn(moving)} style={styles.done} accessibilityLiveRegion="polite" testID="welcome-saved">
          {/* DLN .mw-done: a grey (surface 2) circle with the check in the "good" green. */}
          <Animated.View style={[styles.badge, { backgroundColor: colors.surface2, borderRadius: radius.pill }, badgePop]}>
            <Icons.Check color={colors.good} size={size.tap} weight="fill" />
          </Animated.View>
          <KitText size="heading" role="display" align="center" header>{t('welcome.saved')}</KitText>
          <KitText size="title" role="bodyMedium" tone="text2" align="center">{done}</KitText>
        </Animated.View>
      ) : (
        <Animated.View key={step} entering={enter} style={styles.step}>
          {step === 1 ? (
            <>
              <ScrollView contentContainerStyle={styles.gap20}>
                <View style={styles.art}>
                  <Icons.Sun color={colors.warn} size={SUN} weight="fill" />
                </View>
                <View testID="welcome-hello"><KitText size="heading" role="display" header>{hello}</KitText></View>
                {data.line ? <KitText size="title" role="bodyMedium" tone="text2">{data.line}</KitText> : null}
              </ScrollView>
              <View style={styles.actions}>
                <Button full label={t('welcome.continue')} onPress={() => go(2)} testID="welcome-continue" />
              </View>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <ScrollView contentContainerStyle={styles.gap20}>
                <KitText size="title" role="bodyBold" align="center" header>{t('mood.sleepAsk')}</KitText>
                <MoodPicker value={quality} onChange={setQuality} labels={labels} label={t('mood.sleepAsk')} testID="welcome-sleep" />
              </ScrollView>
              <View style={styles.actions}>
                <Button full label={t('welcome.next')} onPress={() => go(3)} testID="welcome-next" />
                {startAt === 2 ? null : <Button full variant="ghost" label={t('checkin.back')} onPress={() => go(1)} testID="welcome-back2" />}
              </View>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <ScrollView contentContainerStyle={styles.gap20}>
                <KitText size="title" role="bodyBold" align="center" header>{t('welcome.night')}</KitText>
                <View style={styles.times}>
                  {timeField('bed')}
                  {timeField('wake')}
                </View>
                <View style={[styles.hours, { backgroundColor: colors.surface, borderRadius: radius.card }, shadow(1)]} accessible accessibilityLiveRegion="polite" accessibilityLabel={hours ? t('welcome.hoursLabel', { hours }) : t('welcome.noHours')}>
                  <View testID="welcome-hours"><KitText size="hero" role="display" tabular>{hours || '\u2013'}</KitText></View>
                  <KitText size="label" tone="text2">{t('welcome.ofSleep')}</KitText>
                </View>
                {err ? <View accessibilityRole="alert" accessibilityLiveRegion="assertive"><KitText size="label" tone="bad">{err}</KitText></View> : null}
              </ScrollView>
              <View style={styles.actions}>
                <Button full label={t('welcome.save')} onPress={() => void save()} loading={busy} testID="welcome-save" />
                <Button full variant="ghost" label={t('checkin.back')} onPress={() => go(2)} testID="welcome-back3" />
              </View>
            </>
          ) : null}
        </Animated.View>
      )}

      {picker ? (
        <DateTimePicker
          value={toDate(picker === 'bed' ? bed : wake)}
          mode="time"
          is24Hour
          onChange={(_, date) => {
            const w = picker;
            setPicker(null);
            if (!date) return;
            (w === 'bed' ? setBed : setWake)(fromDate(date));
            setErr('');
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // DLN .mw: 12 + safe area at the top, 24 + safe area at the bottom; the step starts 24 under the dots (.mw-step).
  root: { flex: 1, paddingHorizontal: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { flex: 1, gap: 20 },
  gap20: { gap: 20, paddingTop: 24 },
  art: { alignItems: 'center', paddingTop: 16 },
  actions: { gap: 8 },
  times: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1, gap: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16 },
  hours: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 16 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  badge: { width: size.tap * 2, height: size.tap * 2, alignItems: 'center', justifyContent: 'center' },
});

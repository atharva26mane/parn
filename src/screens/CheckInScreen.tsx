import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayPart, todayKey, type DayPart } from '../checkin/logic';
import { finishCheckIn, getCheckIn, getDb, getProfile, saveAnswer, skipCheckIn, type AnswerChange, type CheckIn } from '../db';
import { getLastAnsweredSleep, getSleepRecord, type SleepRecord } from '../db/wellbeing';
import { Button, Chip, IconButton, Icons, KitText, MoodPicker, Slider, TextField, ToastProvider, useToast } from '../components/kit';
import { saveOps, undoSaved } from '../home/saveCards';
import { lineOfDay } from '../home/prefs';
import { haptic } from '../lib/haptics';
import { emitWaterChanged } from '../lib/waterEvents';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { sleepDefaults, sleptMinutes, sleptParts } from '../logic/welcome';
import { useTheme } from '../theme/core';
import { motion as motionTokens, useMotionEnabled } from '../theme/motion';
import { startStep, tenFromQuality, WELCOME_STEPS } from '../welcome/flow';
import { cleanTime } from '../welcome/sleep';

type Props = { visible: boolean; userId: string; name: string; onClose: () => void; onGoHome?: () => void };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const nowMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

type Loaded = { key: string; part: DayPart; first: string; line: string; row: CheckIn | null; sleep: SleepRecord | null };

/**
 * The morning welcome (Daily Log's welcome, with Parn's check-in questions after it):
 * a greeting and the day's line, the sleep face (1 to 5), bedtime and wake time, then wake-ups, breakfast and energy.
 * Sleep is saved as a real record on the wake day, so the water plan starts from the wake time.
 */
export function CheckInScreen(props: Props) {
  if (!props.visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <ToastProvider bottomOffset={24}>
        <Welcome {...props} />
      </ToastProvider>
    </Modal>
  );
}

function Welcome({ userId, name, onClose, onGoHome }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const moving = useMotionEnabled();
  const [data, setData] = useState<Loaded | null>(null);
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [quality, setQuality] = useState(3);
  const [bed, setBed] = useState('');
  const [wake, setWake] = useState('');
  const [errors, setErrors] = useState<{ bed?: string; wake?: string }>({});
  const [energy, setEnergy] = useState(5);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const now = new Date();
      const key = todayKey(now);
      const db = await getDb();
      const [row, profile, sleep, last] = await Promise.all([getCheckIn(db, userId, key), getProfile(db, userId), getSleepRecord(db, userId, key), getLastAnsweredSleep(db, userId, key)]);
      const lines = t('welcome.lines', { returnObjects: true }) as string[];
      const count = Array.isArray(lines) ? lines.length : 0;
      const index = await lineOfDay(db, userId, key, count);
      if (!active) return;
      const routine = { bed: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP, wake: profile?.wake_time ?? PLAN_DEFAULT_WAKE };
      const def = sleepDefaults(routine, last?.bed && last.wake ? { face: 'okay', bed: last.bed, wake: last.wake } : null, nowMinutes(now));
      const answered = sleep && !sleep.skipped ? sleep : null;
      setData({ key, part: dayPart(now), first: firstName(profile?.name || name), line: count ? (lines[index] ?? '') : '', row, sleep });
      setQuality(answered?.quality ?? 3);
      setBed(answered?.bed ?? def.bed);
      setWake(answered?.wake ?? def.wake);
      setEnergy(row?.energy ?? 5);
      setStep(startStep(sleep, row));
      setFinished(false);
    })();
    return () => { active = false; };
  }, [userId, name, t]);

  if (!data) return <View style={[styles.root, { backgroundColor: colors.bg }]} />;
  const key = data.key;
  const total = WELCOME_STEPS.length;
  const question = WELCOME_STEPS[step];
  const isLast = step === total - 1;
  const greeting = data.first ? `${t(`checkin.greet.${data.part}`)}, ${data.first}` : t(`checkin.greet.${data.part}`);
  const labels = t('mood.labels', { returnObjects: true }) as string[];
  const bedOk = cleanTime(bed);
  const wakeOk = cleanTime(wake);
  const slept = bedOk && wakeOk && bedOk !== wakeOk ? sleptParts(sleptMinutes(bedOk, wakeOk)) : null;
  const enter = moving ? FadeInDown.duration(motionTokens.slow) : FadeIn.duration(motionTokens.base);
  const progress = t('checkin.progress', { n: step + 1, total });

  const next = () => setStep((s) => Math.min(total - 1, s + 1));

  async function answer(change: AnswerChange, last = isLast) {
    if (busy) return;
    setBusy(true);
    try {
      const db = await getDb();
      let row = await saveAnswer(db, userId, key, change);
      if (last) {
        row = await finishCheckIn(db, userId, key);
        haptic.success();
        setFinished(true);
      } else next();
      setData((d) => (d ? { ...d, row } : d));
      emitWaterChanged();
    } finally {
      setBusy(false);
    }
  }

  async function saveSleep(skipped: boolean) {
    if (busy) return;
    if (!skipped && (!bedOk || !wakeOk)) {
      setErrors({ bed: bedOk ? undefined : t('welcome.timeError'), wake: wakeOk ? undefined : t('welcome.timeError') });
      haptic.warn();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = await saveOps(userId, [{ table: 'sleep', dayKey: key, bed: skipped ? null : bedOk, wake: skipped ? null : wakeOk, quality: skipped ? null : quality, skipped, src: 'welcome' }]);
      const db = await getDb();
      // The synced check-in keeps the same answer as a 0 to 10 score.
      const row = await saveAnswer(db, userId, key, { sleep_quality: skipped ? null : tenFromQuality(quality) });
      const sleep = await getSleepRecord(db, userId, key);
      setData((d) => (d ? { ...d, row, sleep } : d));
      haptic.success();
      toast({ message: t(skipped ? 'welcome.sleepSkipped' : 'welcome.sleepSaved'), kind: 'success', actionLabel: t('home.undo'), onAction: () => void undoSaved(userId, saved).then(() => setStep(0)) });
      next();
    } finally {
      setBusy(false);
    }
  }

  async function skipAll() {
    const db = await getDb();
    await skipCheckIn(db, userId, key);
    // A skipped morning still leaves a sleep record, so History can show the day was skipped.
    if (!data?.sleep) await saveOps(userId, [{ table: 'sleep', dayKey: key, bed: null, wake: null, quality: null, skipped: true, src: 'welcome' }]);
    emitWaterChanged();
    onClose();
  }

  const done = data.sleep && !data.sleep.skipped && data.sleep.bed && data.sleep.wake ? data.sleep : null;
  const doneParts = done?.bed && done.wake ? sleptParts(sleptMinutes(done.bed, done.wake)) : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.top}>
        <View style={styles.grow}>
          {finished ? null : <KitText size="caption" role="bodySemi" tone="text3">{progress}</KitText>}
        </View>
        <IconButton icon={Icons.X} label={t('checkin.close')} onPress={onClose} />
      </View>
      {finished ? null : (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={progress} accessibilityValue={{ min: 0, max: total, now: step + 1 }} style={[styles.track, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
          <View style={[styles.fill, { width: `${((step + 1) / total) * 100}%`, backgroundColor: colors.accent, borderRadius: radius.pill }]} />
        </View>
      )}

      {finished ? (
        <Animated.View entering={enter} style={styles.center}>
          <KitText size="heading" role="display" header align="center">{data.first ? t('checkin.done.withName', { name: data.first }) : t('checkin.done.noName')}</KitText>
          {done && doneParts ? <KitText tone="text2" align="center">{t('welcome.summary', { h: doneParts.h, m: doneParts.m, wake: done.wake })}</KitText> : null}
          <Button full label={t('checkin.done.home')} onPress={() => { onClose(); onGoHome?.(); }} testID="welcome-home" />
        </Animated.View>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Animated.View key={question} entering={enter} style={styles.body}>
              {question === 'sleep' ? (
                <>
                  <KitText size="title" role="bodyBold" header>{greeting}</KitText>
                  {data.line ? <KitText tone="text2">{data.line}</KitText> : null}
                  <KitText size="subhead" role="bodySemi" header>{t('mood.sleepAsk')}</KitText>
                  <MoodPicker value={quality} onChange={setQuality} labels={labels} label={t('mood.sleepAsk')} testID="welcome-sleep" />
                  <View style={styles.times}>
                    <View style={styles.grow}>
                      <TextField label={t('welcome.bed')} value={bed} onChangeText={(v) => { setBed(v); setErrors((e) => ({ ...e, bed: undefined })); }} placeholder="23:00" keyboardType="numbers-and-punctuation" error={errors.bed} testID="welcome-bed" />
                    </View>
                    <View style={styles.grow}>
                      <TextField label={t('welcome.wake')} value={wake} onChangeText={(v) => { setWake(v); setErrors((e) => ({ ...e, wake: undefined })); }} placeholder="07:00" keyboardType="numbers-and-punctuation" error={errors.wake} testID="welcome-wake" />
                    </View>
                  </View>
                  <View accessibilityLiveRegion="polite">
                    <KitText tone="text2">{slept ? t('welcome.slept', { h: slept.h, m: slept.m }) : t('welcome.sleptUnknown')}</KitText>
                  </View>
                </>
              ) : null}
              {question === 'wakeups' ? (
                <>
                  <KitText size="title" role="bodyBold" header>{t('checkin.wakeups.title')}</KitText>
                  <View style={styles.chips}>
                    {[0, 1, 2, 3, 4].map((n) => <Chip key={n} label={n === 4 ? t('checkin.wakeups.four') : String(n)} selected={data.row?.night_wakeups === n} onPress={() => void answer({ night_wakeups: n })} testID={`welcome-wakeups-${n}`} />)}
                  </View>
                </>
              ) : null}
              {question === 'breakfast' ? (
                <>
                  <KitText size="title" role="bodyBold" header>{t('checkin.breakfast.title')}</KitText>
                  <View style={styles.chips}>
                    {(['yes', 'not_yet', 'skipping'] as const).map((b) => <Chip key={b} label={t(`checkin.breakfast.${b}`)} selected={data.row?.breakfast === b} onPress={() => void answer({ breakfast: b })} testID={`welcome-breakfast-${b}`} />)}
                  </View>
                </>
              ) : null}
              {question === 'energy' ? (
                <>
                  <KitText size="title" role="bodyBold" header>{t('checkin.energy.title')}</KitText>
                  <Slider label={t('welcome.energy')} value={energy} min={0} max={10} step={1} onChange={setEnergy} format={(v) => t('checkin.scale', { n: v })} testID="welcome-energy" />
                </>
              ) : null}
            </Animated.View>
          </ScrollView>
          <View style={styles.footer}>
            {question === 'sleep' ? <Button full label={t('welcome.saveSleep')} onPress={() => void saveSleep(false)} loading={busy} testID="welcome-save" /> : null}
            {question === 'energy' ? <Button full label={t('welcome.finish')} onPress={() => void answer({ energy }, true)} loading={busy} testID="welcome-finish" /> : null}
            <View style={styles.row}>
              {step > 0 ? <Button variant="ghost" label={t('checkin.back')} onPress={() => setStep((s) => Math.max(0, s - 1))} /> : null}
              {question === 'sleep' ? <Button variant="ghost" label={t('welcome.skipSleep')} onPress={() => void saveSleep(true)} testID="welcome-skip-sleep" /> : null}
              <Button variant="ghost" label={t('welcome.skipToday')} onPress={() => void skipAll()} testID="welcome-skip" />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  track: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
  center: { flex: 1, justifyContent: 'center', gap: 24 },
  body: { gap: 16, paddingVertical: 16 },
  times: { flexDirection: 'row', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
});

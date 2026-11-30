import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayPart, firstUnanswered, QUESTIONS, todayKey } from '../checkin/logic';
import { finishCheckIn, getCheckIn, getDb, getProfile, saveAnswer, skipCheckIn, type AnswerChange, type CheckIn } from '../db';
import { ChoiceButton } from '../components/ChoiceButton';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; name: string; onClose: () => void; onGoHome?: () => void };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Full-screen daily check-in. One question at a time. Each answer is saved before moving on. */
export function CheckInScreen({ visible, userId, name, onClose, onGoHome }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [row, setRow] = useState<CheckIn | null>(null);
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [greetPart, setGreetPart] = useState(dayPart(new Date()));
  const [dayKeyValue, setDayKeyValue] = useState(todayKey(new Date()));
  const [profileName, setProfileName] = useState('');

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void (async () => {
      const now = new Date();
      const key = todayKey(now);
      const db = await getDb();
      const current = await getCheckIn(db, userId, key);
      const profile = await getProfile(db, userId);
      if (!active) return;
      setProfileName(profile?.name ?? '');
      setDayKeyValue(key);
      setGreetPart(dayPart(now));
      setRow(current);
      // Resume an unfinished check-in on its first open question; reopening a finished one starts from question 1.
      setStep(current && current.status !== 'in_progress' ? 0 : firstUnanswered(current));
      setFinished(false);
    })();
    return () => { active = false; };
  }, [visible, userId]);

  if (!visible) return null;
  const first = firstName(profileName || name);
  const greeting = first ? `${t(`checkin.greet.${greetPart}`)}, ${first}` : t(`checkin.greet.${greetPart}`);
  const question = QUESTIONS[step];

  async function save(change: AnswerChange, last: boolean) {
    const db = await getDb();
    let next = await saveAnswer(db, userId, dayKeyValue, change);
    if (last) {
      next = await finishCheckIn(db, userId, dayKeyValue);
      setFinished(true);
    } else {
      setStep((s) => s + 1);
    }
    setRow(next);
    emitWaterChanged(); // existing "data changed" signal: Home syncs and refreshes the waiting count
  }

  async function skip() {
    const db = await getDb();
    await skipCheckIn(db, userId, dayKeyValue);
    emitWaterChanged();
    onClose();
  }

  const isLast = step === QUESTIONS.length - 1;
  const answers = [row?.sleep_quality ?? null, row?.night_wakeups ?? null, row?.breakfast ?? null, row?.energy ?? null];
  const current = answers[step];

  function scale(field: 'sleep_quality' | 'energy', lowKey: string, highKey: string) {
    return (
      <View style={styles.block}>
        <View style={styles.wrap}>
          {Array.from({ length: 11 }, (_, n) => (
            <ChoiceButton key={n} compact label={String(n)} a11yLabel={t('checkin.scale', { n })} selected={current === n} onPress={() => void save({ [field]: n }, isLast)} />
          ))}
        </View>
        <View style={styles.ends}>
          <Text style={[styles.end, { color: theme.colors.muted, fontSize: theme.font('caption') }]}>0 · {t(lowKey)}</Text>
          <Text style={[styles.end, { color: theme.colors.muted, fontSize: theme.font('caption'), textAlign: 'right' }]}>10 · {t(highKey)}</Text>
        </View>
      </View>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        {finished ? (
          <View style={styles.center}>
            <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), fontWeight: '700' }}>
              {first ? t('checkin.done.withName', { name: first }) : t('checkin.done.noName')}
            </Text>
            <Pressable onPress={() => { onClose(); onGoHome?.(); }} accessibilityRole="button" accessibilityLabel={t('checkin.done.home')} style={[styles.primary, { backgroundColor: theme.colors.primary, minHeight: theme.touchTarget }]}>
              <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('checkin.done.home')}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{greeting}</Text>
            <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('checkin.progress', { n: step + 1, total: QUESTIONS.length })}</Text>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={t('checkin.progress', { n: step + 1, total: QUESTIONS.length })}
              accessibilityValue={{ min: 0, max: QUESTIONS.length, now: step + 1 }}
              style={[styles.track, { backgroundColor: theme.colors.border }]}
            >
              <View style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%`, height: '100%', backgroundColor: theme.colors.primary, borderRadius: 4 }} />
            </View>
            <ScrollView contentContainerStyle={styles.body}>
              <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{t(`checkin.${question === 'sleep' ? 'sleep' : question}.title`)}</Text>
              {question === 'sleep' ? scale('sleep_quality', 'checkin.sleep.low', 'checkin.sleep.high') : null}
              {question === 'energy' ? scale('energy', 'checkin.energy.low', 'checkin.energy.high') : null}
              {question === 'wakeups' ? (
                <View style={styles.wrap}>
                  {[0, 1, 2, 3, 4].map((n) => (
                    <ChoiceButton key={n} compact={n < 4} label={n === 4 ? t('checkin.wakeups.four') : String(n)} selected={current === n} onPress={() => void save({ night_wakeups: n }, isLast)} />
                  ))}
                </View>
              ) : null}
              {question === 'breakfast' ? (
                <View style={styles.block}>
                  {(['yes', 'not_yet', 'skipping'] as const).map((b) => (
                    <ChoiceButton key={b} label={t(`checkin.breakfast.${b}`)} selected={current === b} onPress={() => void save({ breakfast: b }, isLast)} />
                  ))}
                </View>
              ) : null}
            </ScrollView>
            <View style={styles.footer}>
              <Pressable
                onPress={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: step === 0 }}
                accessibilityLabel={t('checkin.back')}
                style={[styles.secondary, { borderColor: theme.colors.border, minHeight: theme.touchTarget, opacity: step === 0 ? 0.5 : 1 }]}
              >
                <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('checkin.back')}</Text>
              </Pressable>
              {current !== null ? (
                <Pressable
                  onPress={() => (isLast ? void save({}, true) : setStep((s) => s + 1))}
                  accessibilityRole="button"
                  accessibilityLabel={t('checkin.next')}
                  style={[styles.secondary, { borderColor: theme.colors.primary, minHeight: theme.touchTarget }]}
                >
                  <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '700' }}>{t('checkin.next')}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => (row?.status === 'done' ? onClose() : void skip())} accessibilityRole="button" accessibilityLabel={t('checkin.skip')} style={[styles.secondary, { borderColor: theme.colors.border, minHeight: theme.touchTarget }]}>
                <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('checkin.skip')}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 12 },
  center: { flex: 1, justifyContent: 'center', gap: 24 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  body: { gap: 20, paddingVertical: 16 },
  block: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  end: { flex: 1 },
  footer: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  secondary: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  primary: { borderRadius: 999, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
});

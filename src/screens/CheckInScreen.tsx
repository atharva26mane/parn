import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayPart, firstUnanswered, QUESTIONS, todayKey } from '../checkin/logic';
import { finishCheckIn, getCheckIn, getDb, getProfile, saveAnswer, skipCheckIn, type AnswerChange, type CheckIn } from '../db';
import type { NightWater } from '../db/types';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { FacesRow, faceToScore, scoreToFace } from '../components/ui/FacesRow';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';
import { Icon } from '../icons';

type Props = { visible: boolean; userId: string; name: string; onClose: () => void; onGoHome?: () => void };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const WAKEUPS = [0, 1, 2, 3] as const; // 3 means "3 or more"
const NIGHT_WATER: readonly NightWater[] = ['none', 'sips', 'glass', 'more'];

/** One-line reason shown after the last answer. It explains; it never changes anything. */
export function reasonKey(row: Pick<CheckIn, 'sleep_quality' | 'night_wakeups' | 'night_water'> | null): 'good' | 'poor' | 'drankNight' {
  if (row?.night_water === 'glass' || row?.night_water === 'more') return 'drankNight';
  if ((row?.sleep_quality ?? 10) <= 2 || (row?.night_wakeups ?? 0) >= 3) return 'poor';
  return 'good';
}

/** Wake-up check-in. One question per screen, a progress bar, Skip always visible. Each answer is saved before moving on. */
export function CheckInScreen({ visible, userId, name, onClose, onGoHome }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [row, setRow] = useState<CheckIn | null>(null);
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [dayKeyValue, setDayKeyValue] = useState(todayKey(new Date()));
  const [profileName, setProfileName] = useState('');
  const [greetPart, setGreetPart] = useState(dayPart(new Date()));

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
  const question = QUESTIONS[step];
  const isLast = step === QUESTIONS.length - 1;

  async function save(change: AnswerChange) {
    const db = await getDb();
    let next = await saveAnswer(db, userId, dayKeyValue, change);
    if (isLast) {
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

  const progress = ((finished ? QUESTIONS.length : step + 1) / QUESTIONS.length) * 100;
  const label = `${t('checkin.progress', { n: Math.min(step + 1, QUESTIONS.length), total: QUESTIONS.length })}`;
  const faceLabels: [string, string, string, string, string] = [t('checkin.sleep.f0'), t('checkin.sleep.f1'), t('checkin.sleep.f2'), t('checkin.sleep.f3'), t('checkin.sleep.f4')];

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          {!finished && step > 0 ? <Pressable accessibilityRole="button" accessibilityLabel={t('checkin.back')} onPress={() => setStep((s) => Math.max(0, s - 1))} style={styles.iconBtn}><Icon name="back" size={24} color={theme.colors.text} /></Pressable> : <View style={styles.iconBtn} />}
          <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: QUESTIONS.length, now: finished ? QUESTIONS.length : step + 1 }} style={[styles.track, { backgroundColor: theme.colors.primarySoft }]}>
            <View style={{ width: `${progress}%`, height: '100%', backgroundColor: theme.colors.primary, borderRadius: 4 }} />
          </View>
          {finished ? <View style={styles.iconBtn} /> : <Pressable accessibilityRole="button" accessibilityLabel={t('checkin.skip')} onPress={() => (row?.status === 'done' ? onClose() : void skip())} style={styles.iconBtn}><Icon name="close" size={24} color={theme.colors.text} /></Pressable>}
        </View>

        {finished ? (
          <View style={styles.center}>
            <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), fontWeight: '700', textAlign: 'center' }}>{t('checkin.building')}</Text>
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('body'), textAlign: 'center' }}>{t('checkin.buildingHelp')}</Text>
            <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('body'), textAlign: 'center' }}>{t(`checkin.reason.${reasonKey(row)}`)}</Text>
            <Button label={t('checkin.done.home')} onPress={() => { onClose(); onGoHome?.(); }} style={styles.fullWidth} />
          </View>
        ) : (
          <View style={styles.body}>
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{first ? `${t(`checkin.greet.${greetPart}`)}, ${first}` : t(`checkin.greet.${greetPart}`)}</Text>
            <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), fontWeight: '700' }}>{t(`checkin.${question === 'nightWater' ? 'nightWater' : question}.title`)}</Text>
            {question === 'sleep' ? (
              <FacesRow value={row?.sleep_quality == null ? null : scoreToFace(row.sleep_quality)} labels={faceLabels} onChange={(i) => void save({ sleep_quality: faceToScore(i) })} />
            ) : null}
            {question === 'wakeups' ? (
              <View style={styles.chips}>
                {WAKEUPS.map((n) => <Chip key={n} label={n === 3 ? t('checkin.wakeups.three') : String(n)} selected={row?.night_wakeups != null && Math.min(row.night_wakeups, 3) === n} onPress={() => void save({ night_wakeups: n })} />)}
              </View>
            ) : null}
            {question === 'nightWater' ? (
              <View style={styles.chips}>
                {NIGHT_WATER.map((v) => <Chip key={v} label={t(`checkin.nightWater.${v}`)} selected={row?.night_water === v} onPress={() => void save({ night_water: v })} />)}
              </View>
            ) : null}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  body: { flex: 1, justifyContent: 'center', gap: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  center: { flex: 1, justifyContent: 'center', gap: 16 },
  fullWidth: { alignSelf: 'stretch' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

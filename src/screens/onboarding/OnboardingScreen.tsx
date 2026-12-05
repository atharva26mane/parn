import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addFirstWaterLog, completeOnboarding, getDb, getProfile, saveOnboardingStep, saveProfile, setSetting } from '../../db';
import { LANGUAGES, type LanguageCode } from '../../i18n';
import { usePreferences, useTheme } from '../../theme';

type Props = { userId: string; googleName: string; initialStep: number; onDone: () => void };
type TimeField = 'wake' | 'sleep' | null;

const DEFAULT_WAKE = '06:30';
const DEFAULT_SLEEP = '23:00';
const toDate = (value: string) => {
  const [hour, minute] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date;
};
const formatTime = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

export function OnboardingScreen({ userId, googleName, initialStep, onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const preferences = usePreferences();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(initialStep);
  const [name, setName] = useState(googleName);
  const [age, setAge] = useState('');
  const [wakeTime, setWakeTime] = useState(DEFAULT_WAKE);
  const [sleepTime, setSleepTime] = useState(DEFAULT_SLEEP);
  const [goal, setGoal] = useState('2500');
  const [picker, setPicker] = useState<TimeField>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [completeMessage, setCompleteMessage] = useState(false);

  useEffect(() => {
    void (async () => {
      const db = await getDb();
      const profile = await getProfile(db, userId);
      if (!profile) return;
      setName(profile.name ?? googleName);
      setAge(profile.age?.toString() ?? '');
      setWakeTime(profile.wake_time ?? DEFAULT_WAKE);
      setSleepTime(profile.sleep_time ?? DEFAULT_SLEEP);
      setGoal(profile.daily_goal_ml.toString());
    })();
  }, [googleName, userId]);

  useEffect(() => {
    if (!completeMessage) return;
    const timer = setTimeout(onDone, 800);
    return () => clearTimeout(timer);
  }, [completeMessage, onDone]);

  const details = useMemo(() => ({
    0: { title: t('onboarding.language.title'), description: t('onboarding.language.description') },
    1: { title: t('onboarding.name.title'), description: t('onboarding.name.description') },
    2: { title: t('onboarding.age.title'), description: t('onboarding.age.description') },
    3: { title: t('onboarding.schedule.title'), description: t('onboarding.schedule.description') },
    4: { title: t('onboarding.goal.title'), description: t('onboarding.goal.description') },
    5: { title: t('onboarding.privacy.title'), description: t('onboarding.privacy.description') },
    6: { title: t('onboarding.notifications.title'), description: t('onboarding.notifications.description') },
    7: { title: t('onboarding.firstLog.title'), description: t('onboarding.firstLog.description') },
  }), [t]);

  const moveTo = async (next: number) => {
    const db = await getDb();
    await saveOnboardingStep(db, userId, next);
    setStep(next);
    setError(null);
  };
  const advance = async () => {
    setError(null);
    try {
      setBusy(true);
      const db = await getDb();
      if (step === 0) {
        preferences.setLanguage(preferences.language);
        await setSetting(db, `language:${userId}`, preferences.language);
      } else if (step === 1) {
        if (!name.trim()) throw new Error('name');
        await saveProfile(db, userId, { name: name.trim() });
      } else if (step === 2) {
        const value = Number(age);
        if (!Number.isInteger(value) || value < 5 || value > 110) throw new Error('age');
        await saveProfile(db, userId, { age: value });
      } else if (step === 3) {
        if (wakeTime === sleepTime) throw new Error('times');
        await saveProfile(db, userId, { wake_time: wakeTime, sleep_time: sleepTime });
      } else if (step === 4) {
        const value = Number(goal);
        if (!Number.isInteger(value) || value < 500 || value > 6000) throw new Error('goal');
        await saveProfile(db, userId, { daily_goal_ml: value });
      }
      await moveTo(step + 1);
    } catch (cause) {
      setError(t(`onboarding.errors.${cause instanceof Error ? cause.message : 'save'}`));
    } finally {
      setBusy(false);
    }
  };
  const selectLanguage = (language: LanguageCode) => {
    preferences.setLanguage(language);
  };
  const requestNotifications = async () => {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    await moveTo(7);
  };
  const writeFirstLog = async () => {
    setError(null);
    try {
      setBusy(true);
      const db = await getDb();
      await addFirstWaterLog(db, userId);
      await completeOnboarding(db, userId);
      setCompleteMessage(true);
    } catch {
      setError(t('onboarding.errors.save'));
    } finally {
      setBusy(false);
    }
  };
  const value = step === 4 ? Number(goal) : 0;
  const inputStyle = [styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, fontSize: theme.font('title'), minHeight: 56 }];
  const buttonStyle = [styles.primary, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: 52 }];

  return <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background, paddingTop: insets.top + theme.spacing.lg, paddingBottom: insets.bottom + theme.spacing.lg, paddingHorizontal: theme.spacing.lg }]} keyboardShouldPersistTaps="handled">
    <View style={styles.top}>
      {step > 0 ? <Pressable onPress={() => void moveTo(step - 1)} disabled={busy || completeMessage} accessibilityRole="button" accessibilityLabel={t('onboarding.back')} style={styles.backArrow}><Text style={{ color: theme.colors.text, fontSize: theme.font('title') }}>‹</Text></Pressable> : <View style={styles.backArrow} />}
      <View accessible accessibilityRole="progressbar" accessibilityLabel={t('onboarding.progressLabel', { step: step + 1, total: 8 })} accessibilityValue={{ min: 1, max: 8, now: step + 1 }} style={[styles.progressTrack, { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill }]}><View style={[styles.progressFill, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, width: `${((step + 1) / 8) * 100}%` }]} /></View>
    </View>
    <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), fontWeight: '700', marginTop: 12 }}>{details[step as keyof typeof details].title}</Text>
    <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{details[step as keyof typeof details].description}</Text>
    <View style={styles.content}>
      {step === 0 ? <View style={styles.options}>{LANGUAGES.map((language) => <Pressable key={language.code} onPress={() => selectLanguage(language.code)} accessibilityRole="radio" accessibilityState={{ selected: preferences.language === language.code }} accessibilityLabel={language.label} style={[styles.option, styles.row, { minHeight: 60, borderColor: preferences.language === language.code ? theme.colors.primary : theme.colors.border, borderWidth: preferences.language === language.code ? 2 : 1, borderRadius: theme.radius.md, backgroundColor: preferences.language === language.code ? theme.colors.primarySoft : theme.colors.surface }]}><Text style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: preferences.language === language.code ? '700' : '500', flex: 1 }}>{language.label}</Text><Text style={{ color: theme.colors.primary, fontSize: theme.font('title') }}>{preferences.language === language.code ? '✓' : ''}</Text></Pressable>)}</View> : null}
      {step === 1 ? <><Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('onboarding.name.label')}</Text><TextInput value={name} onChangeText={setName} accessibilityLabel={t('onboarding.name.label')} autoCapitalize="words" style={inputStyle} /></> : null}
      {step === 2 ? <><Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('onboarding.age.label')}</Text><TextInput value={age} onChangeText={setAge} accessibilityLabel={t('onboarding.age.label')} keyboardType="number-pad" style={inputStyle} /></> : null}
      {step === 3 ? <View style={styles.options}>{(['wake', 'sleep'] as const).map((field) => <View key={field} style={styles.field}><Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t(`onboarding.schedule.${field}`)}</Text><Pressable onPress={() => setPicker(field)} accessibilityRole="button" accessibilityLabel={t(`onboarding.schedule.${field}`)} style={[styles.option, { minHeight: 60, borderColor: theme.colors.border, borderRadius: theme.radius.md, backgroundColor: theme.colors.surface }]}><Text style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{field === 'wake' ? wakeTime : sleepTime}</Text></Pressable></View>)}</View> : null}
      {step === 4 ? <><Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('onboarding.goal.label')}</Text><TextInput value={goal} onChangeText={setGoal} accessibilityLabel={t('onboarding.goal.label')} keyboardType="number-pad" style={inputStyle} /><Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('onboarding.goal.glasses', { count: Number.isFinite(value) ? (value / 250).toFixed(1) : '0' })}</Text></> : null}
      {step === 5 ? <View style={styles.privacy}>{(['stored', 'synced', 'delete', 'medical'] as const).map((line) => <Text key={line} style={{ color: theme.colors.text, fontSize: theme.font('body') }}>• {t(`onboarding.privacy.${line}`)}</Text>)}</View> : null}
      {step === 7 ? <View style={[styles.summary, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.lg }]}>{([['onboarding.plan.goal', `${goal} ml`], ['onboarding.plan.wake', wakeTime], ['onboarding.plan.sleep', sleepTime]] as const).map(([k, v]) => <View key={k} style={styles.row}><Text style={{ color: theme.colors.muted, fontSize: theme.font('body'), flex: 1 }}>{t(k)}</Text><Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '700' }}>{v}</Text></View>)}<Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('onboarding.plan.note')}</Text></View> : null}
      {step === 7 ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.success, fontSize: theme.font('body') }}>{completeMessage ? t('onboarding.firstLog.done') : ''}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
    </View>
    {picker ? <DateTimePicker value={toDate(picker === 'wake' ? wakeTime : sleepTime)} mode="time" is24Hour onChange={(_, date) => { setPicker(null); if (date) (picker === 'wake' ? setWakeTime : setSleepTime)(formatTime(date)); }} /> : null}
    {step === 6 ? <View style={styles.actions}><Pressable onPress={() => void requestNotifications()} disabled={busy} accessibilityRole="button" accessibilityLabel={t('onboarding.notifications.allow')} style={buttonStyle}><Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('onboarding.notifications.allow')}</Text></Pressable><Pressable onPress={() => void moveTo(7)} disabled={busy} accessibilityRole="button" accessibilityLabel={t('onboarding.notifications.notNow')} style={[styles.secondary, { borderColor: theme.colors.border, borderRadius: theme.radius.pill, minHeight: theme.touchTarget }]}><Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('onboarding.notifications.notNow')}</Text></Pressable></View> : step === 7 ? <Pressable onPress={() => void writeFirstLog()} disabled={busy || completeMessage} accessibilityRole="button" accessibilityLabel={t('onboarding.firstLog.button')} style={buttonStyle}>{busy ? <ActivityIndicator color={theme.colors.onPrimary} /> : <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('onboarding.firstLog.button')}</Text>}</Pressable> : <Pressable onPress={() => void advance()} disabled={busy} accessibilityRole="button" accessibilityLabel={step === 5 ? t('onboarding.privacy.button') : t('onboarding.continue')} style={buttonStyle}>{busy ? <ActivityIndicator color={theme.colors.onPrimary} /> : <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{step === 5 ? t('onboarding.privacy.button') : t('onboarding.continue')}</Text>}</Pressable>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summary: { borderWidth: 1, padding: 16, gap: 12 },
  progressTrack: { flex: 1, height: 8, overflow: 'hidden' },
  progressFill: { height: '100%' },
  content: { flex: 1, gap: 12 },
  options: { gap: 8 },
  option: { borderWidth: 1, justifyContent: 'center', paddingHorizontal: 16 },
  field: { gap: 4 },
  input: { borderWidth: 1.5, paddingHorizontal: 16 },
  privacy: { gap: 8 },
  actions: { gap: 8 },
  primary: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  secondary: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, paddingHorizontal: 20 },
  back: { alignItems: 'center', justifyContent: 'center' },
});

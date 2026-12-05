import { useEffect, useMemo, useState } from 'react';
import { mealsEnabledKey } from '../checkin/useMealGate';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES } from '../i18n';
import type { TFunction } from 'i18next';
import { onLastTapChanged, readLastTap, type LastTap } from '../widget/diagnostics';
import { SettingRow } from '../components/SettingRow';
import { SearchBar } from '../components/SearchBar';
import { GoalSheet } from '../components/GoalSheet';
import { WaterUnitsSheet } from '../components/WaterUnitsSheet';
import { SwitchRow } from '../components/SwitchRow';
import { PermissionCard } from '../components/PermissionCard';
import { CheckInScreen } from './CheckInScreen';
import { ScheduledRemindersScreen } from './ScheduledRemindersScreen';
import { getCheckInEnabled, setCheckInEnabled } from '../checkin/prefs';
import { usePreferences, useTheme, type TextScale, type ThemeMode } from '../theme';
import { signOut } from '../lib/auth';
import { Card } from '../components/ui/Card';
import { FeedbackSheet } from '../components/FeedbackSheet';
import { DeleteAccountScreen } from './DeleteAccountScreen';
import { LockScreen } from '../lock/LockScreen';
import { clearPin, hasPin } from '../lock/pin';
import { waterStreak, type Streak } from '../lib/streak';
import { shiftKey } from '../lib/water';
import { dayTotalsBetween } from '../db';
import { dayKey } from '../lib/day';
import { getDb, getSetting, setSetting, getPlanPrefs, getProfile, getWaterUnits, readRecoveryDiagnostic, savePlanPrefs, saveProfile, type RecoveryDiagnostic } from '../db';
import { emitWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, formatTime, parseHHMM, type WaterUnits } from '../lib/water';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { cancelWaterReminders, emitRemindersChanged, getRemindersEnabled, sendTestReminder, setRemindersEnabled, useNotificationPermission } from '../reminders';
import { validateSchedule, type PlanSettings, type ScheduleError, SLOT_OPTIONS } from '../plan';

type Props = { userId: string; name: string; onBeforeSignOut: () => void };
const SECTION_LABEL: Record<string, string> = { water: 'you.sections.water', reminders: 'you.sections.notifications', checkin: 'you.sections.moments', privacy: 'you.sections.privacy', help: 'you.sections.help', account: 'you.sections.account', about: 'you.sections.about' };
type Item = { section: string; title: string; description: string; value?: string; switchValue?: boolean; onSwitch?: (next: boolean) => void; icon?: 'language' | 'look' | 'account'; action: () => void };
type Picker = 'wake' | 'sleep' | null;

function toDate(hhmm: string): Date {
  const { h, m } = parseHHMM(hhmm) ?? { h: 7, m: 0 };
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function lastTapLine(tap: LastTap | null, t: TFunction): string {
  if (!tap) return t('widget.tap.none');
  const d = new Date(tap.at);
  const time = `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return t('widget.tap.line', { time, result: t(`widget.tap.result.${tap.result}`), reason: t(`widget.tap.reason.${tap.reason}`) });
}

function recoveryLine(recovery: RecoveryDiagnostic | null, t: TFunction): string {
  if (!recovery) return t('recovery.none');
  const d = new Date(recovery.at);
  const time = `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return t('recovery.line', { time, result: t(`recovery.result.${recovery.result}`), reason: t(`recovery.reason.${recovery.reason}`) });
}

export function SettingsScreen({ userId, name, onBeforeSignOut }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const prefs = usePreferences();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);
  const [remindersOn, setRemindersOn] = useState(true);
  const [lastTap, setLastTap] = useState<LastTap | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDiagnostic | null>(null);
  // The Settings tab stays mounted, so keep the line current whenever a widget tap is recorded.
  useEffect(() => {
    const load = () => void readLastTap().then(setLastTap);
    load();
    return onLastTapChanged(load);
  }, []);
  const [checkInOn, setCheckInOn] = useState(true);
  const [mealsOn, setMealsOn] = useState(false);
  const [lockOn, setLockOn] = useState(false);
  const [shareOn, setShareOn] = useState(false);
  const [settingPin, setSettingPin] = useState(false);
  const [feedback, setFeedback] = useState<'feature' | 'bug' | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [streak, setStreak] = useState<Streak>({ current: 0, best: 0 });
  const [listOpen, setListOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const notifications = useNotificationPermission();
  const [schedule, setSchedule] = useState<PlanSettings>({ wake: PLAN_DEFAULT_WAKE, sleep: PLAN_DEFAULT_SLEEP, goalMl: DEFAULT_GOAL_ML, slotMinutes: 60, stopHours: 2 });

  useEffect(() => {
    void getDb().then(async (db) => {
      setUnits(await getWaterUnits(db, userId));
      setRemindersOn(await getRemindersEnabled(db, userId));
      setLastTap(await readLastTap());
      setRecovery(await readRecoveryDiagnostic());
      setCheckInOn(await getCheckInEnabled(db, userId));
      setMealsOn((await getSetting(db, mealsEnabledKey(userId))) === 'yes');
      setLockOn(await hasPin(userId));
      setShareOn((await getSetting(db, `shareToday:${userId}`)) === 'yes');
      const today = dayKey(new Date());
      const from = shiftKey(today, -365);
      const goalNow = (await getProfile(db, userId))?.daily_goal_ml ?? DEFAULT_GOAL_ML;
      setStreak(waterStreak(await dayTotalsBetween(db, userId, from, today), goalNow, from, today));
      const profile = await getProfile(db, userId);
      const p = await getPlanPrefs(db, userId);
      setSchedule({
        wake: profile?.wake_time ?? PLAN_DEFAULT_WAKE,
        sleep: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP,
        goalMl: profile?.daily_goal_ml ?? DEFAULT_GOAL_ML,
        slotMinutes: p.slotMinutes as PlanSettings['slotMinutes'],
        stopHours: p.stopHours,
      });
    });
  }, [userId]);

  // Validates the whole proposed schedule first. A blocked change is never saved.
  async function savePlan(next: PlanSettings) {
    const error: ScheduleError | null = validateSchedule(next);
    if (error) {
      Alert.alert(t('plan.errors.title'), t(`plan.errors.${error}`));
      return false;
    }
    const db = await getDb();
    await saveProfile(db, userId, { wake_time: next.wake, sleep_time: next.sleep, daily_goal_ml: next.goalMl });
    await savePlanPrefs(db, userId, { slotMinutes: next.slotMinutes, stopHours: next.stopHours });
    setSchedule(next);
    emitWaterChanged();
    emitRemindersChanged();
    return true;
  }

  async function toggleReminders(next: boolean) {
    setRemindersOn(next);
    const db = await getDb();
    await setRemindersEnabled(db, userId, next);
    if (!next) await cancelWaterReminders();
    emitRemindersChanged();
  }

  async function toggleLock(next: boolean) {
    if (next) { setSettingPin(true); return; }
    await clearPin(userId);
    setLockOn(false);
  }

  async function toggleMeals(next: boolean) {
    setMealsOn(next);
    await setSetting(await getDb(), mealsEnabledKey(userId), next ? 'yes' : 'no');
  }

  async function toggleCheckIn(next: boolean) {
    setCheckInOn(next);
    await setCheckInEnabled(await getDb(), userId, next);
  }

  const items = useMemo<Item[]>(() => [
    { section: 'language', title: t('settings.language'), description: t('settings.languageHelp'), value: LANGUAGES.find((l) => l.code === prefs.language)?.label, icon: 'language', action: () => prefs.setLanguage(prefs.language === 'en' ? 'hi' : prefs.language === 'hi' ? 'mr' : 'en') },
    { section: 'look', title: t('settings.theme'), description: t('settings.themeHelp'), value: t(`settings.themeValues.${prefs.mode}`), icon: 'look', action: () => prefs.setMode(prefs.mode === 'system' ? 'light' : prefs.mode === 'light' ? 'dark' : 'system' as ThemeMode) },
    { section: 'look', title: t('settings.contrast'), description: t('settings.contrastHelp'), value: prefs.highContrast ? t('common.on') : t('common.off'), action: () => prefs.setHighContrast(!prefs.highContrast) },
    { section: 'look', title: t('settings.textSize'), description: t('settings.textSizeHelp'), value: t(`settings.textValues.${prefs.textScale}`), action: () => prefs.setTextScale(prefs.textScale === 'normal' ? 'large' : prefs.textScale === 'large' ? 'extraLarge' : 'normal' as TextScale) },
    { section: 'water', title: t('settingsWater.wake'), description: t('settingsWater.wakeHelp'), value: schedule.wake, action: () => setPicker('wake') },
    { section: 'water', title: t('settingsWater.sleep'), description: t('settingsWater.sleepHelp'), value: schedule.sleep, action: () => setPicker('sleep') },
    { section: 'water', title: t('settingsWater.goal'), description: t('settingsWater.goalHelp'), value: t('settingsWater.goalValue', { ml: schedule.goalMl }), action: () => setGoalOpen(true) },
    { section: 'water', title: t('settingsWater.slot'), description: t('settingsWater.slotHelp'), value: t('settingsWater.slotValue', { minutes: schedule.slotMinutes }), action: () => {
      const i = SLOT_OPTIONS.indexOf(schedule.slotMinutes);
      void savePlan({ ...schedule, slotMinutes: SLOT_OPTIONS[(i + 1) % SLOT_OPTIONS.length] });
    } },
    { section: 'water', title: t('settingsWater.stop'), description: t('settingsWater.stopHelp'), value: t('settingsWater.stopValue', { hours: schedule.stopHours }), action: () => {
      const next = schedule.stopHours >= 4 ? 1 : schedule.stopHours + 1;
      void savePlan({ ...schedule, stopHours: next });
    } },
    { section: 'water', title: t('settings.waterUnits'), description: t('settings.waterUnitsHelp'), value: t('water.unitsValue', { glass: units.glass, cup: units.cup, katori: units.katori }), action: () => setUnitsOpen(true) },
    { section: 'reminders', title: t('reminders.switch.title'), description: t('reminders.switch.help'), switchValue: remindersOn, onSwitch: (next) => void toggleReminders(next), action: () => undefined },
    { section: 'reminders', title: t('widget.tap.title'), description: lastTapLine(lastTap, t), action: () => undefined },
    { section: 'reminders', title: t('reminders.test.title'), description: t('reminders.test.help'), action: () => void sendTestReminder(userId).then(() => Alert.alert(t('reminders.test.title'), t('reminders.test.sent'))) },
    { section: 'reminders', title: t('scheduled.title'), description: t('scheduled.help'), action: () => setListOpen(true) },
    { section: 'checkin', title: t('checkin.switch.title'), description: t('checkin.switch.help'), switchValue: checkInOn, onSwitch: (next) => void toggleCheckIn(next), action: () => undefined },
    { section: 'checkin', title: t('meal.switchTitle'), description: t('meal.switchHelp'), switchValue: mealsOn, onSwitch: (next) => void toggleMeals(next), action: () => undefined },
    { section: 'checkin', title: t('checkin.open.title'), description: t('checkin.open.help'), action: () => setCheckInOpen(true) },
    { section: 'look', title: t('share.switchTitle'), description: t('share.switchHelp'), switchValue: shareOn, onSwitch: (next) => { setShareOn(next); void getDb().then((db) => setSetting(db, `shareToday:${userId}`, next ? 'yes' : 'no')); }, action: () => undefined },
    { section: 'privacy', title: t('lock.switchTitle'), description: t('lock.switchHelp'), switchValue: lockOn, onSwitch: (next) => void toggleLock(next), action: () => undefined },
    { section: 'help', title: t('you.suggest'), description: '', action: () => setFeedback('feature') },
    { section: 'help', title: t('you.bug'), description: '', action: () => setFeedback('bug') },
    { section: 'account', title: t('you.deleteAccount'), description: t('you.deleteHelp'), action: () => setDeleteOpen(true) },
    { section: 'account', title: t('settings.signOut'), description: t('settings.signOutHelp'), icon: 'account', action: () => { onBeforeSignOut(); void signOut(); } },
    { section: 'about', title: t('recovery.last'), description: recoveryLine(recovery, t), action: () => undefined },
    { section: 'about', title: t('settings.about'), description: t('settings.aboutHelp'), action: () => Alert.alert(t('app.name'), t('app.tagline')) },
  ], [onBeforeSignOut, prefs, t, units, schedule, remindersOn, checkInOn, mealsOn, lockOn, shareOn, recovery, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = items.filter((item) => `${item.title} ${item.description} ${item.value ?? ''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

  return (
    <ScrollView contentContainerStyle={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), fontWeight: '700' }}>{t('you.tab')}</Text>
      <Card style={{ gap: 4 }}>
        <Text style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{name}</Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('you.goal', { ml: schedule.goalMl })}</Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('you.streak', { n: streak.current, best: streak.best })}</Text>
      </Card>
      <SearchBar value={query} onChangeText={setQuery} placeholder={t('settings.search')} />
      {['language', 'look', 'water', 'reminders', 'checkin', 'privacy', 'help', 'account', 'about'].map((section) => {
        const rows = filtered.filter((item) => item.section === section);
        return rows.length ? (
          <View key={section} style={styles.section}>
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.5 }}>{t(SECTION_LABEL[section] ?? `settings.sections.${section}`)}</Text>
            {section === 'reminders' && notifications.allowed === false ? <PermissionCard onOpenSettings={notifications.openSettings} /> : null}
            <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
              {rows.map((item) => item.onSwitch ? <SwitchRow key={item.title} title={item.title} description={item.description} value={item.switchValue ?? false} onValueChange={item.onSwitch} /> : <SettingRow key={item.title} title={item.title} description={item.description} value={item.value} icon={item.icon} onPress={item.action} />)}
            </View>
          </View>
        ) : null;
      })}
      {filtered.length === 0 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('settings.noResults')}</Text> : null}

      {picker ? (
        <DateTimePicker
          value={toDate(picker === 'wake' ? schedule.wake : schedule.sleep)}
          mode="time"
          is24Hour
          onChange={(_, date) => {
            const field = picker;
            setPicker(null);
            if (date) void savePlan(field === 'wake' ? { ...schedule, wake: formatTime(date) } : { ...schedule, sleep: formatTime(date) });
          }}
        />
      ) : null}
      <GoalSheet visible={goalOpen} initial={schedule.goalMl} onClose={() => setGoalOpen(false)} onSave={(ml) => { setGoalOpen(false); void savePlan({ ...schedule, goalMl: ml }); }} />
      <ScheduledRemindersScreen visible={listOpen} userId={userId} onClose={() => setListOpen(false)} />
      <CheckInScreen visible={checkInOpen} userId={userId} name={name} onClose={() => setCheckInOpen(false)} />
      <LockScreen mode="set" visible={settingPin} userId={userId} onDone={() => { setSettingPin(false); setLockOn(true); }} onCancel={() => setSettingPin(false)} />
      <FeedbackSheet kind={feedback} userId={userId} onClose={() => setFeedback(null)} />
      <DeleteAccountScreen visible={deleteOpen} userId={userId} onClose={() => setDeleteOpen(false)} onDeleted={() => { setDeleteOpen(false); Alert.alert(t('deleteAccount.title'), t('deleteAccount.done')); onBeforeSignOut(); void signOut(); }} />
      <WaterUnitsSheet visible={unitsOpen} userId={userId} onClose={() => setUnitsOpen(false)} onSaved={setUnits} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ root: { flexGrow: 1, padding: 24, gap: 16 }, section: { gap: 8 }, card: { borderWidth: 1, paddingHorizontal: 16 } });

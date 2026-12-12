import { useEffect, useMemo, useState } from 'react';
import Constants from 'expo-constants';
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
import { GalleryScreen } from './GalleryScreen';
import { getCheckInEnabled, setCheckInEnabled } from '../checkin/prefs';
import { getAiOn, setAiOn } from '../ai/aiPrefs';
import { THEME_NAMES, usePreferences, useTheme, type TextScale, type ThemeMode } from '../theme';
import { useToast } from '../components/kit';
import { signOut } from '../lib/auth';
import { getDb, getPlanPrefs, getProfile, getWaterUnits, readRecoveryDiagnostic, savePlanPrefs, saveProfile, type RecoveryDiagnostic } from '../db';
import { emitWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, formatTime, parseHHMM, type WaterUnits } from '../lib/water';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { cancelWaterReminders, emitRemindersChanged, getRemindersEnabled, sendTestReminder, setRemindersEnabled, useNotificationPermission } from '../reminders';
import { validateSchedule, type PlanSettings, type ScheduleError, SLOT_OPTIONS } from '../plan';

type Props = { userId: string; name: string; onBeforeSignOut: () => void };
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
  const toast = useToast();
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [versionTaps, setVersionTaps] = useState(0);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  // Tap the version 5 times to open the design gallery.
  const tapVersion = () => {
    const left = 5 - (versionTaps + 1);
    if (left <= 0) { setVersionTaps(0); setGalleryOpen(true); return; }
    setVersionTaps(versionTaps + 1);
    if (left <= 3) toast({ message: t('settings.galleryLeft', { count: left }) });
  };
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
  const [listOpen, setListOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [aiOn, setAiOnState] = useState(false);
  const notifications = useNotificationPermission();
  const [schedule, setSchedule] = useState<PlanSettings>({ wake: PLAN_DEFAULT_WAKE, sleep: PLAN_DEFAULT_SLEEP, goalMl: DEFAULT_GOAL_ML, slotMinutes: 60, stopHours: 2 });

  useEffect(() => {
    void getDb().then(async (db) => {
      setUnits(await getWaterUnits(db, userId));
      setRemindersOn(await getRemindersEnabled(db, userId));
      setLastTap(await readLastTap());
      setRecovery(await readRecoveryDiagnostic());
      setCheckInOn(await getCheckInEnabled(db, userId));
      setAiOnState(await getAiOn(db, userId));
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

  // AI help sends words and logs to an AI service, so turning it on asks first (consent before any AI use).
  async function saveAi(next: boolean) {
    setAiOnState(next);
    await setAiOn(await getDb(), userId, next);
  }
  function toggleAi(next: boolean) {
    if (!next) { void saveAi(false); return; }
    Alert.alert(t('ai.consent.title'), t('ai.consent.text'), [
      { text: t('ai.consent.cancel'), style: 'cancel' },
      { text: t('ai.consent.agree'), onPress: () => void saveAi(true) },
    ]);
  }

  async function toggleCheckIn(next: boolean) {
    setCheckInOn(next);
    await setCheckInEnabled(await getDb(), userId, next);
  }

  const items = useMemo<Item[]>(() => [
    { section: 'language', title: t('settings.language'), description: t('settings.languageHelp'), value: LANGUAGES.find((l) => l.code === prefs.language)?.label, icon: 'language', action: () => prefs.setLanguage(prefs.language === 'en' ? 'hi' : prefs.language === 'hi' ? 'mr' : 'en') },
    { section: 'look', title: t('settings.theme'), description: t('settings.themeHelp'), value: t(`settings.themeValues.${prefs.mode}`), icon: 'look', action: () => prefs.setMode(prefs.mode === 'system' ? 'light' : prefs.mode === 'light' ? 'dark' : 'system' as ThemeMode) },
    { section: 'look', title: t('settings.palette'), description: t('settings.paletteHelp'), value: t(`settings.paletteValues.${prefs.themeName}`), action: () => prefs.setThemeName(THEME_NAMES[(THEME_NAMES.indexOf(prefs.themeName) + 1) % THEME_NAMES.length]) },
    { section: 'account', title: t('ai.settingRow'), description: t('ai.settingHelp'), switchValue: aiOn, onSwitch: toggleAi, action: () => undefined },
    { section: 'look', title: t('settings.haptics'), description: t('settings.hapticsHelp'), switchValue: prefs.haptics, onSwitch: (next) => prefs.setHaptics(next), action: () => undefined },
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
    { section: 'checkin', title: t('checkin.open.title'), description: t('checkin.open.help'), action: () => setCheckInOpen(true) },
    { section: 'account', title: t('settings.signOut'), description: t('settings.signOutHelp'), icon: 'account', action: () => { onBeforeSignOut(); void signOut(); } },
    { section: 'about', title: t('recovery.last'), description: recoveryLine(recovery, t), action: () => undefined },
    { section: 'about', title: t('settings.about'), description: t('settings.aboutHelp'), action: () => Alert.alert(t('app.name'), t('app.tagline')) },
    { section: 'about', title: t('settings.version'), description: t('app.name'), value: t('settings.versionValue', { version }), action: tapVersion },
  ], [onBeforeSignOut, prefs, t, units, schedule, remindersOn, checkInOn, aiOn, recovery, userId, versionTaps]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = items.filter((item) => `${item.title} ${item.description} ${item.value ?? ''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

  return (
    <ScrollView contentContainerStyle={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{t('settings.title')}</Text>
      <SearchBar value={query} onChangeText={setQuery} placeholder={t('settings.search')} />
      {['language', 'look', 'water', 'reminders', 'checkin', 'account', 'about'].map((section) => {
        const rows = filtered.filter((item) => item.section === section);
        return rows.length ? (
          <View key={section} style={styles.section}>
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' }}>{t(`settings.sections.${section}`)}</Text>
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
      <GalleryScreen visible={galleryOpen} onClose={() => setGalleryOpen(false)} />
      <WaterUnitsSheet visible={unitsOpen} userId={userId} onClose={() => setUnitsOpen(false)} onSaved={setUnits} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ root: { flexGrow: 1, padding: 24, gap: 16 }, section: { gap: 8 }, card: { borderWidth: 1, paddingHorizontal: 16 } });

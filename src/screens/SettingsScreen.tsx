// Settings in Daily Log's look: groups of rows with round icons. Account (sign out, delete account), Water, Reminders,
// Check-in, App (theme, PIN lock, language, text size, contrast, vibration, AI helper) and About, with the
// "not medical advice" note at the bottom. Search filters every row.
import { useEffect, useMemo, useState } from 'react';
import Constants from 'expo-constants';
import { Alert as RNAlert, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TFunction } from 'i18next';
import { LANGUAGES, type LanguageCode } from '../i18n';
import { onLastTapChanged, readLastTap, type LastTap } from '../widget/diagnostics';
import { Alert, Button, Icons, KitText, PageHeader, SettingsGroup, SettingsRow, TextField, TileGrid, useToast } from '../components/kit';
import { InsightsSheet } from '../history/InsightsSheet';
import { PastDaySheet } from '../history/PastDaySheet';
import { useTodayKey } from '../lib/useTodayKey';
import type { Icon } from '../components/kit/icons';
import { GoalSheet } from '../components/GoalSheet';
import { WaterUnitsSheet } from '../components/WaterUnitsSheet';
import { WelcomeScreen } from './WelcomeScreen';
import { getSlotsOff, setSlotsOff } from '../home/prefs';
import type { SlotId, SlotState } from '../logic/checkinSlots';
import { ScheduledRemindersScreen } from './ScheduledRemindersScreen';
import { GalleryScreen } from './GalleryScreen';
import { getCheckInEnabled, setCheckInEnabled } from '../checkin/prefs';
import { getAiOn, setAiOn } from '../ai/aiPrefs';
import { THEME_NAMES, usePreferences, useTheme, type Palette, type TextScale, type ThemeMode, type ThemeName } from '../theme';
import { signOut } from '../lib/auth';
import { getDb, getPlanPrefs, getProfile, getWaterUnits, readRecoveryDiagnostic, savePlanPrefs, saveProfile, type RecoveryDiagnostic } from '../db';
import { emitWaterChanged } from '../lib/waterEvents';
import { emitDayChanged } from '../lib/dayEvents';
import { DEFAULT_MEAL_TIMES, LINK_MEALS, usualMeals, type LinkMeal, type UsualMeals } from '../reminders/mealLink';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, formatTime, parseHHMM, type WaterUnits } from '../lib/water';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { cancelWaterReminders, emitRemindersChanged, getAlarmStyle, getRemindersEnabled, sendTestReminder, setAlarmStyle, setRemindersEnabled, useNotificationPermission } from '../reminders';
import { validateSchedule, type PlanSettings, type ScheduleError, SLOT_OPTIONS } from '../plan';
import { hasPin } from '../lock/pinStore';
import { LockScreen, type LockMode } from '../lock/LockScreen';
import { deleteMyAccount } from '../lib/accountRemote';
import type { DeletionResult } from '../lib/account';
import { ChoiceSheet } from '../settings/ChoiceSheet';
import { AlertsSheet } from '../settings/AlertsSheet';
import { LockSheet } from '../settings/LockSheet';
import { DeleteAccountSheet, newDeleteCode } from '../settings/DeleteAccountSheet';

type Props = { userId: string; name: string; onBeforeSignOut: () => void; /** Today on a past day opened from Insights goes to Home. */ onGoToday?: () => void; deleteAccount?: (userId: string) => Promise<DeletionResult> };
type Group = 'account' | 'water' | 'reminders' | 'checkin' | 'app' | 'about';
const GROUPS: Group[] = ['account', 'water', 'reminders', 'checkin', 'app', 'about'];
type Row = { group: Group; key: string; title: string; description?: string; value?: string; icon: Icon; iconColor?: keyof Palette; danger?: boolean } & (
  | { kind: 'link'; onPress: () => void }
  | { kind: 'switch'; checked: boolean; onChange: (next: boolean) => void }
  | { kind: 'info' }
);
type Picker = 'wake' | 'sleep' | LinkMeal | null;
type Sheet = 'theme' | 'language' | 'text' | 'lock' | 'alerts' | null;

function toDate(hhmm: string): Date {
  const { h, m } = parseHHMM(hhmm) ?? { h: 7, m: 0 };
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function shortTime(at: number): string {
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function lastTapLine(tap: LastTap | null, t: TFunction): string {
  if (!tap) return t('widget.tap.none');
  return t('widget.tap.line', { time: shortTime(tap.at), result: t(`widget.tap.result.${tap.result}`), reason: t(`widget.tap.reason.${tap.reason}`) });
}

function recoveryLine(recovery: RecoveryDiagnostic | null, t: TFunction): string {
  if (!recovery) return t('recovery.none');
  return t('recovery.line', { time: shortTime(recovery.at), result: t(`recovery.result.${recovery.result}`), reason: t(`recovery.reason.${recovery.reason}`) });
}

export function SettingsScreen({ userId, name, onBeforeSignOut, onGoToday, deleteAccount = deleteMyAccount }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const prefs = usePreferences();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [versionTaps, setVersionTaps] = useState(0);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [pastDay, setPastDay] = useState<string | null>(null);
  const today = useTodayKey();
  const [picker, setPicker] = useState<Picker>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [lockOn, setLockOn] = useState(false);
  const [lockMode, setLockMode] = useState<Exclude<LockMode, 'unlock'> | null>(null);
  const [del, setDel] = useState({ open: false, code: '' });
  const [remindersOn, setRemindersOn] = useState(true);
  const [alarmOn, setAlarmOn] = useState(false);
  const [lastTap, setLastTap] = useState<LastTap | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDiagnostic | null>(null);
  const [checkInOn, setCheckInOn] = useState(true);
  const [slotsOff, setSlotsOffState] = useState<NonNullable<SlotState['off']>>({});
  const [listOpen, setListOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [aiOn, setAiOnState] = useState(false);
  const notifications = useNotificationPermission();
  const [meals, setMeals] = useState<UsualMeals>({ ...DEFAULT_MEAL_TIMES });
  const [schedule, setSchedule] = useState<PlanSettings>({ wake: PLAN_DEFAULT_WAKE, sleep: PLAN_DEFAULT_SLEEP, goalMl: DEFAULT_GOAL_ML, slotMinutes: 60, stopHours: 2 });

  // The Settings tab stays mounted, so keep the line current whenever a widget tap is recorded.
  useEffect(() => {
    const load = () => void readLastTap().then(setLastTap);
    load();
    return onLastTapChanged(load);
  }, []);

  useEffect(() => {
    void hasPin(userId).then(setLockOn, () => setLockOn(false));
    void getDb().then(async (db) => {
      setUnits(await getWaterUnits(db, userId));
      setRemindersOn(await getRemindersEnabled(db, userId));
      setAlarmOn(await getAlarmStyle(db, userId));
      setRecovery(await readRecoveryDiagnostic());
      setCheckInOn(await getCheckInEnabled(db, userId));
      setSlotsOffState(await getSlotsOff(db, userId));
      setAiOnState(await getAiOn(db, userId));
      const profile = await getProfile(db, userId);
      const p = await getPlanPrefs(db, userId);
      setMeals(usualMeals(profile));
      setSchedule({
        wake: profile?.wake_time ?? PLAN_DEFAULT_WAKE,
        sleep: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP,
        goalMl: profile?.daily_goal_ml ?? DEFAULT_GOAL_ML,
        slotMinutes: p.slotMinutes as PlanSettings['slotMinutes'],
        stopHours: p.stopHours,
      });
    });
  }, [userId]);

  // Tap the version 5 times to open the design gallery.
  function tapVersion() {
    const left = 5 - (versionTaps + 1);
    if (left <= 0) { setVersionTaps(0); setGalleryOpen(true); return; }
    setVersionTaps(versionTaps + 1);
    if (left <= 3) toast({ message: t('settings.galleryLeft', { count: left }) });
  }

  // Checks the whole proposed schedule first. A blocked change is never saved.
  async function savePlan(next: PlanSettings) {
    const error: ScheduleError | null = validateSchedule(next);
    if (error) {
      RNAlert.alert(t('plan.errors.title'), t(`plan.errors.${error}`));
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

  // Usual meal times: meal-linked reminders fire from these when the meal is not logged.
  async function saveMeal(meal: LinkMeal, time: string) {
    const next = { ...meals, [meal]: time };
    setMeals(next);
    await saveProfile(await getDb(), userId, { [`${meal}_time`]: time });
    emitRemindersChanged();
    emitDayChanged();
  }

  async function toggleReminders(next: boolean) {
    setRemindersOn(next);
    const db = await getDb();
    await setRemindersEnabled(db, userId, next);
    if (!next) await cancelWaterReminders();
    emitRemindersChanged();
  }

  // Vibrate on silent: each reminder also gets a quiet alarm that vibrates when the phone is on silent.
  async function toggleAlarm(next: boolean) {
    setAlarmOn(next);
    await setAlarmStyle(await getDb(), userId, next);
    emitRemindersChanged();
  }

  // AI help sends words and logs to an AI service, so turning it on asks first (consent before any AI use).
  async function saveAi(next: boolean) {
    setAiOnState(next);
    await setAiOn(await getDb(), userId, next);
  }
  function toggleAi(next: boolean) {
    if (!next) { void saveAi(false); return; }
    RNAlert.alert(t('ai.consent.title'), t('ai.consent.text'), [
      { text: t('ai.consent.cancel'), style: 'cancel' },
      { text: t('ai.consent.agree'), onPress: () => void saveAi(true) },
    ]);
  }

  async function toggleCheckIn(next: boolean) {
    setCheckInOn(next);
    await setCheckInEnabled(await getDb(), userId, next);
  }

  /** Daily Log Next's per check-in switches; the meals switch turns breakfast, lunch and dinner on or off together. */
  async function toggleSlots(ids: SlotId[], on: boolean) {
    const next = { ...slotsOff };
    ids.forEach((id) => {
      if (on) delete next[id];
      else next[id] = true;
    });
    setSlotsOffState(next);
    await setSlotsOff(await getDb(), userId, next);
  }

  function pickLock(mode: Exclude<LockMode, 'unlock'>) {
    setSheet(null);
    setLockMode(mode);
  }
  function lockDone() {
    const mode = lockMode;
    setLockMode(null);
    setLockOn(mode !== 'off');
    toast({ message: t(mode === 'off' ? 'lockSettings.offToast' : mode === 'change' ? 'lockSettings.changedToast' : 'lockSettings.onToast'), kind: 'success' });
  }

  async function confirmDelete(): Promise<DeletionResult> {
    const result = await deleteAccount(userId);
    if (result === 'ok') {
      setDel({ open: false, code: '' });
      onBeforeSignOut();
      await signOut();
    }
    return result;
  }

  const languageLabel = LANGUAGES.find((l) => l.code === prefs.language)?.label ?? prefs.language;
  const rows = useMemo<Row[]>(() => [
    { group: 'account', key: 'who', kind: 'info', title: name || t('settings.account.signedIn'), description: t('settings.account.signedInHelp'), icon: Icons.User },
    { group: 'account', key: 'signOut', kind: 'link', title: t('settings.signOut'), description: t('settings.signOutHelp'), icon: Icons.CaretLeft, onPress: () => { onBeforeSignOut(); void signOut(); } },
    { group: 'account', key: 'delete', kind: 'link', danger: true, title: t('deleteAccount.row'), description: t('deleteAccount.rowHelp'), icon: Icons.Trash, onPress: () => setDel({ open: true, code: newDeleteCode() }) },
    { group: 'water', key: 'wake', kind: 'link', title: t('settingsWater.wake'), description: t('settingsWater.wakeHelp'), value: schedule.wake, icon: Icons.Sun, iconColor: 'water', onPress: () => setPicker('wake') },
    { group: 'water', key: 'sleep', kind: 'link', title: t('settingsWater.sleep'), description: t('settingsWater.sleepHelp'), value: schedule.sleep, icon: Icons.Moon, iconColor: 'water', onPress: () => setPicker('sleep') },
    { group: 'water', key: 'goal', kind: 'link', title: t('settingsWater.goal'), description: t('settingsWater.goalHelp'), value: t('settingsWater.goalValue', { ml: schedule.goalMl }), icon: Icons.Target, iconColor: 'water', onPress: () => setGoalOpen(true) },
    { group: 'water', key: 'slot', kind: 'link', title: t('settingsWater.slot'), description: t('settingsWater.slotHelp'), value: t('settingsWater.slotValue', { minutes: schedule.slotMinutes }), icon: Icons.Timer, iconColor: 'water', onPress: () => {
      const i = SLOT_OPTIONS.indexOf(schedule.slotMinutes);
      void savePlan({ ...schedule, slotMinutes: SLOT_OPTIONS[(i + 1) % SLOT_OPTIONS.length] });
    } },
    { group: 'water', key: 'stop', kind: 'link', title: t('settingsWater.stop'), description: t('settingsWater.stopHelp'), value: t('settingsWater.stopValue', { hours: schedule.stopHours }), icon: Icons.ClockIcon, iconColor: 'water', onPress: () => {
      void savePlan({ ...schedule, stopHours: schedule.stopHours >= 4 ? 1 : schedule.stopHours + 1 });
    } },
    { group: 'water', key: 'units', kind: 'link', title: t('settings.waterUnits'), description: t('settings.waterUnitsHelp'), value: t('water.unitsValue', { glass: units.glass, cup: units.cup, katori: units.katori }), icon: Icons.Drop, iconColor: 'water', onPress: () => setUnitsOpen(true) },
    { group: 'reminders', key: 'remOn', kind: 'switch', title: t('reminders.switch.title'), description: t('reminders.switch.help'), icon: Icons.Bell, checked: remindersOn, onChange: (next) => void toggleReminders(next) },
    { group: 'reminders', key: 'alerts', kind: 'link', title: t('alerts.title'), description: t('alerts.rowHelp'), icon: Icons.Bell, onPress: () => setSheet('alerts') },
    { group: 'reminders', key: 'remAlarm', kind: 'switch', title: t('reminders.alarm.title'), description: t('reminders.alarm.help'), icon: Icons.Vibrate, checked: alarmOn, onChange: (next) => void toggleAlarm(next) },
    ...LINK_MEALS.map((m): Row => ({ group: 'reminders', key: `meal-${m}`, kind: 'link', title: t(`reminders.meal.usual.${m}`), description: t('reminders.meal.usualHelp'), value: meals[m], icon: Icons.ForkKnife, iconColor: 'catFood', onPress: () => setPicker(m) })),
    { group: 'reminders', key: 'remTest', kind: 'link', title: t('reminders.test.title'), description: t('reminders.test.help'), icon: Icons.PaperPlaneRight, onPress: () => void sendTestReminder(userId).then(() => toast({ message: t('reminders.test.sent'), kind: 'success' })) },
    { group: 'reminders', key: 'remList', kind: 'link', title: t('scheduled.title'), description: t('scheduled.help'), icon: Icons.ListChecks, onPress: () => setListOpen(true) },
    { group: 'reminders', key: 'widgetTap', kind: 'info', title: t('widget.tap.title'), description: lastTapLine(lastTap, t), icon: Icons.Info },
    { group: 'checkin', key: 'ciOn', kind: 'switch', title: t('checkin.switch.title'), description: t('checkin.switch.help'), icon: Icons.CheckCircle, iconColor: 'catMood', checked: checkInOn, onChange: (next) => void toggleCheckIn(next) },
    ...(checkInOn ? ([
      { group: 'checkin', key: 'ciWake', kind: 'switch', title: t('checkin.deck.settings.wake'), description: t('checkin.deck.settings.wakeSub'), icon: Icons.Sun, iconColor: 'catSleep', checked: !slotsOff.wake, onChange: (next: boolean) => void toggleSlots(['wake'], next) },
      { group: 'checkin', key: 'ciMeals', kind: 'switch', title: t('checkin.deck.settings.meals'), description: t('checkin.deck.settings.mealsSub'), icon: Icons.ForkKnife, iconColor: 'catFood', checked: !(slotsOff.breakfast && slotsOff.lunch && slotsOff.dinner), onChange: (next: boolean) => void toggleSlots(['breakfast', 'lunch', 'dinner'], next) },
      { group: 'checkin', key: 'ciSleep', kind: 'switch', title: t('checkin.deck.settings.sleep'), description: t('checkin.deck.settings.sleepSub'), icon: Icons.Moon, iconColor: 'catSleep', checked: !slotsOff.sleep, onChange: (next: boolean) => void toggleSlots(['sleep'], next) },
    ] as const) : []),
    { group: 'checkin', key: 'ciOpen', kind: 'link', title: t('checkin.open.title'), description: t('checkin.open.help'), icon: Icons.Heartbeat, iconColor: 'catMood', onPress: () => setCheckInOpen(true) },
    { group: 'app', key: 'theme', kind: 'link', title: t('settings.theme'), description: t('settings.themeHelp'), value: `${t(`settings.themeValues.${prefs.mode}`)} · ${t(`settings.paletteValues.${prefs.themeName}`)}`, icon: Icons.PaletteIcon, onPress: () => setSheet('theme') },
    { group: 'app', key: 'lock', kind: 'link', title: t('lockSettings.title'), description: t('lockSettings.rowHelp'), value: lockOn ? t('common.on') : t('common.off'), icon: Icons.Lock, onPress: () => setSheet('lock') },
    { group: 'app', key: 'language', kind: 'link', title: t('settings.language'), description: t('settings.languageHelp'), value: languageLabel, icon: Icons.Globe, onPress: () => setSheet('language') },
    { group: 'app', key: 'text', kind: 'link', title: t('settings.textSize'), description: t('settings.textSizeHelp'), value: t(`settings.textValues.${prefs.textScale}`), icon: Icons.NoteIcon, onPress: () => setSheet('text') },
    { group: 'app', key: 'contrast', kind: 'switch', title: t('settings.contrast'), description: t('settings.contrastHelp'), icon: Icons.Sun, checked: prefs.highContrast, onChange: (next) => prefs.setHighContrast(next) },
    { group: 'app', key: 'haptics', kind: 'switch', title: t('settings.haptics'), description: t('settings.hapticsHelp'), icon: Icons.Vibrate, checked: prefs.haptics, onChange: (next) => prefs.setHaptics(next) },
    { group: 'app', key: 'ai', kind: 'switch', title: t('ai.settingRow'), description: t('ai.settingHelp'), icon: Icons.Sparkle, checked: aiOn, onChange: toggleAi },
    { group: 'about', key: 'about', kind: 'link', title: t('settings.about'), description: t('settings.aboutHelp'), icon: Icons.Leaf, onPress: () => RNAlert.alert(t('app.name'), t('app.tagline')) },
    { group: 'about', key: 'recovery', kind: 'info', title: t('recovery.last'), description: recoveryLine(recovery, t), icon: Icons.Info },
    { group: 'about', key: 'version', kind: 'link', title: t('settings.version'), description: t('app.name'), value: t('settings.versionValue', { version }), icon: Icons.Info, onPress: tapVersion },
  ], [name, t, onBeforeSignOut, schedule, meals, units, remindersOn, alarmOn, userId, lastTap, checkInOn, slotsOff, prefs, lockOn, languageLabel, aiOn, recovery, version, versionTaps]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim().toLocaleLowerCase();
  const shown = q ? rows.filter((r) => `${r.title} ${r.description ?? ''} ${r.value ?? ''}`.toLocaleLowerCase().includes(q)) : rows;

  const drawRow = (r: Row) => {
    const common = { title: r.title, description: r.description, icon: r.icon, iconColor: r.iconColor, danger: r.danger, testID: `set-${r.key}` };
    if (r.kind === 'switch') return <SettingsRow key={r.key} {...common} kind="switch" checked={r.checked} onChange={r.onChange} />;
    if (r.kind === 'info') return <SettingsRow key={r.key} {...common} kind="custom" right={null} />;
    return <SettingsRow key={r.key} {...common} value={r.value} onPress={r.onPress} />;
  };

  return (
    <ScrollView contentContainerStyle={[styles.root, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 16 }]} keyboardShouldPersistTaps="handled">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <TileGrid tiles={[{ key: 'insights', label: t('insights.title'), icon: Icons.ChartBar, color: 'accent', onPress: () => setInsightsOpen(true) }]} />
      <View style={styles.search}>
        <TextField label={t('settings.search')} value={query} onChangeText={setQuery} placeholder={t('settings.searchHint')} testID="settings-search" />
      </View>
      {GROUPS.map((group) => {
        const list = shown.filter((r) => r.group === group);
        const permission = group === 'reminders' && notifications.allowed === false && !q;
        if (!list.length && !permission) return null;
        return (
          <View key={group}>
            {permission ? (
              <View style={styles.alert}>
                <Alert tone="warn" icon={Icons.Bell} title={t('reminders.blocked.title')} text={t('reminders.blocked.body')} actions={<Button small variant="secondary" label={t('reminders.blocked.button')} onPress={notifications.openSettings} />} />
              </View>
            ) : null}
            {list.length ? <SettingsGroup title={t(`settings.sections.${group}`)} testID={`set-group-${group}`}>{list.map(drawRow)}</SettingsGroup> : null}
          </View>
        );
      })}
      {shown.length === 0 ? <KitText tone="text2" align="center">{t('settings.noResults')}</KitText> : null}
      <KitText size="label" tone="text3" align="center" style={styles.note}>{t('settings.notMedical')}</KitText>

      {picker ? (
        <DateTimePicker
          value={toDate(picker === 'wake' ? schedule.wake : picker === 'sleep' ? schedule.sleep : meals[picker])}
          mode="time"
          is24Hour
          onChange={(_, date) => {
            const field = picker;
            setPicker(null);
            if (!date) return;
            if (field === 'wake' || field === 'sleep') void savePlan(field === 'wake' ? { ...schedule, wake: formatTime(date) } : { ...schedule, sleep: formatTime(date) });
            else void saveMeal(field, formatTime(date));
          }}
        />
      ) : null}
      <ChoiceSheet
        visible={sheet === 'theme'}
        title={t('settings.theme')}
        onClose={() => setSheet(null)}
        testID="theme-sheet"
        groups={[
          { label: t('settings.themeMode'), value: prefs.mode, options: (['system', 'light', 'dark'] as ThemeMode[]).map((m) => ({ value: m, label: t(`settings.themeValues.${m}`) })), onChange: (v) => prefs.setMode(v as ThemeMode), testID: 'theme-mode' },
          { label: t('settings.palette'), value: prefs.themeName, options: THEME_NAMES.map((n) => ({ value: n, label: t(`settings.paletteValues.${n}`) })), onChange: (v) => prefs.setThemeName(v as ThemeName), testID: 'theme-palette' },
        ]}
      />
      <ChoiceSheet visible={sheet === 'language'} title={t('settings.language')} note={t('settings.languageNote')} onClose={() => setSheet(null)} testID="language-sheet" groups={[{ label: t('settings.language'), value: prefs.language, options: LANGUAGES.map((l) => ({ value: l.code, label: l.label })), onChange: (v) => prefs.setLanguage(v as LanguageCode) }]} />
      <ChoiceSheet visible={sheet === 'text'} title={t('settings.textSize')} onClose={() => setSheet(null)} testID="text-sheet" groups={[{ label: t('settings.textSize'), value: prefs.textScale, options: (['normal', 'large', 'extraLarge'] as TextScale[]).map((s) => ({ value: s, label: t(`settings.textValues.${s}`) })), onChange: (v) => prefs.setTextScale(v as TextScale) }]} />
      <AlertsSheet visible={sheet === 'alerts'} userId={userId} onClose={() => setSheet(null)} />
      <LockSheet visible={sheet === 'lock'} on={lockOn} onClose={() => setSheet(null)} onPick={pickLock} />
      {lockMode ? <LockScreen mode={lockMode} userId={userId} onDone={lockDone} onCancel={() => setLockMode(null)} /> : null}
      <DeleteAccountSheet visible={del.open} code={del.code} onClose={() => setDel({ open: false, code: '' })} onDelete={confirmDelete} />
      <InsightsSheet visible={insightsOpen} onClose={() => setInsightsOpen(false)} userId={userId} goal={schedule.goalMl} today={today} onOpenDay={setPastDay} />
      <PastDaySheet userId={userId} dayKey={pastDay} today={today} onClose={() => setPastDay(null)} onToday={() => { setPastDay(null); onGoToday?.(); }} />
      <GoalSheet visible={goalOpen} initial={schedule.goalMl} onClose={() => setGoalOpen(false)} onSave={(ml) => { setGoalOpen(false); void savePlan({ ...schedule, goalMl: ml }); }} />
      <ScheduledRemindersScreen visible={listOpen} userId={userId} onClose={() => setListOpen(false)} />
      <WelcomeScreen visible={checkInOpen} userId={userId} name={name} onClose={() => setCheckInOpen(false)} />
      <GalleryScreen visible={galleryOpen} onClose={() => setGalleryOpen(false)} />
      <WaterUnitsSheet visible={unitsOpen} userId={userId} onClose={() => setUnitsOpen(false)} onSaved={setUnits} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 48 },
  search: { marginBottom: 24 },
  alert: { marginBottom: 12 },
  note: { marginTop: 8, paddingHorizontal: 16 },
});

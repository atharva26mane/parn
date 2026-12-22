// Settings in Daily Log Next's order: search, tiles, then Account (who and sync, version, sign out with a second tap,
// delete account), Profile (your name), Water (goal stepper, plan times, meal times, sizes), App (reminders, alerts,
// check-ins, theme, lock, language, AI helper), This phone (text size, contrast, vibration) and About, with the
// "not medical advice" note at the bottom. Search filters every row and hides the tiles.
// The X in the header and Android's back button go back to More (Daily Log Next's leaveSettings). The page rises 8 px
// into place each time it opens, unless the phone asks for less motion.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Constants from 'expo-constants';
import { Alert as RNAlert, BackHandler, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TFunction } from 'i18next';
import { LANGUAGES, type LanguageCode } from '../i18n';
import { onLastTapChanged, readLastTap, type LastTap } from '../widget/diagnostics';
import { Alert, Button, Glyph, IconButton, Icons, InlineField, KitText, PageHeader, SearchField, SettingsGroup, SettingsNote, SettingsRow, Stepper, TAB_BAR_SPACE, useToast } from '../components/kit';
import { useTodayKey } from '../lib/useTodayKey';
import type { Icon, IconProps } from '../components/kit/icons';
import { WaterUnitsSheet } from '../components/WaterUnitsSheet';
import { WelcomeScreen } from './WelcomeScreen';
import { getSlotsOff, setSlotsOff } from '../home/prefs';
import { getSyncStatus, type SyncStatus } from '../sync/engine';
import { cleanName, GOAL_MAX, GOAL_MIN, GOAL_STEP, NAME_MAX, nextTextScale, PAGE_RISE_PX, SIGN_OUT_ARM_MS, stepGoal, themeRowParts } from '../settings/page';
import type { SlotId, SlotState } from '../logic/checkinSlots';
import { ScheduledRemindersScreen } from './ScheduledRemindersScreen';
import { HabitsSheet } from '../track/HabitsSheet';
import { AiSheet } from '../settings/AiSheet';
import { BackupSheet } from '../settings/BackupSheet';
import { FeedbackSheet } from '../feedback/FeedbackSheet';
import type { Invoke } from '../ai/client';
import { MedsSheet } from '../track/MedsSheet';
import { useTrack } from '../track/useTrack';
import { GalleryScreen } from './GalleryScreen';
import { getCheckInEnabled, setCheckInEnabled } from '../checkin/prefs';
import { getAiOn, setAiOn } from '../ai/aiPrefs';
import { usePreferences, useTheme, type Palette } from '../theme';
import { size } from '../theme/tokens';
import { motion, useMotionEnabled } from '../theme/motion';
import { signOut } from '../lib/auth';
import { getDb, getPlanPrefs, getProfile, getWaterUnits, readRecoveryDiagnostic, savePlanPrefs, saveProfile, type RecoveryDiagnostic } from '../db';
import { emitCopyButtons, getCopyButtons, setCopyButtons } from '../home/copyButtons';
import { emitShoreAnim, getShoreAnim, setShoreAnim } from '../shore/shore';
import { emitWaterChanged, onWaterChanged } from '../lib/waterEvents';
import { emitDayChanged } from '../lib/dayEvents';
import { DEFAULT_MEAL_TIMES, LINK_MEALS, usualMeals, type LinkMeal, type UsualMeals } from '../reminders/mealLink';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, formatTime, parseHHMM, type WaterUnits } from '../lib/water';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { emitRemindersChanged, getAlarmStyle, setAlarmStyle, useNotificationPermission } from '../reminders';
import { validateSchedule, type PlanSettings, type ScheduleError, SLOT_OPTIONS } from '../plan';
import { hasPin } from '../lock/pinStore';
import { LockScreen, type LockMode } from '../lock/LockScreen';
import { deleteMyAccount } from '../lib/accountRemote';
import type { DeletionResult } from '../lib/account';
import { ChoiceSheet } from '../settings/ChoiceSheet';
import { ThemeSheet } from '../settings/ThemeSheet';
import { CategoriesSheet } from '../settings/CategoriesSheet';
import { customCount, useCategories } from '../settings/categories';
import { BottleSheet } from '../water/BottleSheet';
import { loadBottle, saveBottleSize, type BottleData } from '../water/bottleStore';
import { getCafCutoff, setCafCutoff } from '../track/trackLogic';
import { getSavedAlertStyles, getStopAfter } from '../reminders/alerts';
import { alertsSummary } from '../reminders/sheet';
import { onRemindersChanged } from '../reminders/events';
import { isOnboardingRedoOpen, openOnboardingRedo } from './onboarding/redo';
import { AlertsSheet } from '../settings/AlertsSheet';
import { LockSheet } from '../settings/LockSheet';
import { DeleteAccountSheet, newDeleteCode } from '../settings/DeleteAccountSheet';
import { useWaterSound } from '../water/sound';
import { useTiltTest } from '../water/tiltTest';
import { tiltText, useWeatherRow } from '../weather/useWeatherRow';
import { useVersionLabel } from '../updates/useOtaUpdate';

type Props = { userId: string; name: string; /** The signed-in email, shown at the top of Account as in Daily Log Next. */ email?: string; onBeforeSignOut: () => void; /** The AI call for "Check my AI access". */ invoke?: Invoke; deleteAccount?: (userId: string) => Promise<DeletionResult> };
type Group = 'account' | 'profile' | 'water' | 'reminders' | 'tracking' | 'look' | 'data' | 'about' | 'advanced';
// Daily Log Next PR 35: short groups, and Advanced closed until tapped (a search opens it).
const GROUPS: Group[] = ['account', 'profile', 'water', 'reminders', 'tracking', 'look', 'data', 'about'];
type Row = { group: Group; key: string; title: string; /** Searched and read out, not shown. */ description?: string; /** The small line under the title, only where Daily Log Next shows one. */ sub?: string; /** A grey note under the row, inside the card. */ note?: string; value?: string; icon: Icon; iconColor?: keyof Palette; danger?: boolean } & (
  | { kind: 'link'; onPress: () => void; chevron?: boolean }
  | { kind: 'switch'; checked: boolean; onChange: (next: boolean) => void }
  | { kind: 'info' }
  | { kind: 'custom'; right: ReactNode }
);
type Picker = 'wake' | 'sleep' | 'caf' | LinkMeal | null;
type Sheet = 'theme' | 'language' | 'lock' | 'alerts' | 'cats' | 'bottle' | null;

/** Daily Log Next's cloud icon for the Weather sky row. */
function CloudIcon(props: IconProps) {
  return <Glyph name="cloud" {...props} />;
}

/** Daily Log Next's AI helper icon. */
function AiIcon(props: IconProps) {
  return <Glyph name="ai" {...props} />;
}

/** Daily Log Next's speaker icon for the Water sound row. */
function Speaker(props: IconProps) {
  return <Glyph name="speaker" {...props} />;
}

/** Daily Log Next's OpenRow caret: points down, and turns over (120 ms) while the rows under it are open. */
function OpenCaret({ open, animate }: { open: boolean; animate: boolean }) {
  const { colors } = useTheme();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.set(animate ? withTiming(open ? 1 : 0, { duration: motion.fast, easing: motion.ease }) : open ? 1 : 0);
  }, [animate, open, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 180}deg` }] }));
  return <Animated.View style={style}><Icons.CaretDown size={size.iconSm} color={colors.text3} /></Animated.View>;
}

/** Daily Log Next's coffee icon for the Caffeine cutoff row (the kit has no named shortcut for it). */
function Coffee(props: IconProps) {
  return <Glyph name="coffee" {...props} />;
}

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

export function SettingsScreen({ userId, name, email = '', onBeforeSignOut, invoke, deleteAccount = deleteMyAccount }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const prefs = usePreferences();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [versionTaps, setVersionTaps] = useState(0);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  // "1.0.0 · update 22 Dec 21:40" once an over-the-air update runs (src/updates).
  const versionText = useVersionLabel(version);
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [unitsOpen, setUnitsOpen] = useState(false);
  const today = useTodayKey();
  const { data: track } = useTrack(userId, today);
  const [aiOpen, setAiOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [advOpen, setAdvOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState<'meds' | 'habits' | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [lockOn, setLockOn] = useState(false);
  const [lockMode, setLockMode] = useState<Exclude<LockMode, 'unlock'> | null>(null);
  const [del, setDel] = useState({ open: false, code: '' });
  const [alarmOn, setAlarmOn] = useState(false);
  const [copyOn, setCopyOn] = useState(false);
  const [waterSound, setWaterSound] = useWaterSound();
  const [shoreOn, setShoreOn] = useState(true);
  const [lastTap, setLastTap] = useState<LastTap | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDiagnostic | null>(null);
  const [checkInOn, setCheckInOn] = useState(true);
  const [slotsOff, setSlotsOffState] = useState<NonNullable<SlotState['off']>>({});
  const [listOpen, setListOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [aiOn, setAiOnState] = useState(false);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [savedName, setSavedName] = useState('');
  const [signOutArmed, setSignOutArmed] = useState(false);
  const notifications = useNotificationPermission();
  const [meals, setMeals] = useState<UsualMeals>({ ...DEFAULT_MEAL_TIMES });
  const [schedule, setSchedule] = useState<PlanSettings>({ wake: PLAN_DEFAULT_WAKE, sleep: PLAN_DEFAULT_SLEEP, goalMl: DEFAULT_GOAL_ML, slotMinutes: 60, stopHours: 2 });
  const [bottle, setBottle] = useState<BottleData | null>(null);
  const [cafCut, setCafCut] = useState('');
  const [alertsValue, setAlertsValue] = useState('');
  const cats = useCategories(userId);
  const navigation = useNavigation();
  const focused = useIsFocused();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const wxRow = useWeatherRow(userId, t, toast);
  const tilt = useTiltTest(focused);

  // The X and Android's back button both go back to More, where Settings was opened from.
  const leave = useCallback(() => navigation.navigate('More' as never), [navigation]);
  useFocusEffect(useCallback(() => {
    // While "Redo questions" is open over the tabs, back belongs to the questionnaire (it steps back there).
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOnboardingRedoOpen()) return false;
      leave();
      return true;
    });
    return () => sub.remove();
  }, [leave]));

  // Daily Log Next's page enter: each time Settings opens it fades in and rises 8 px into place (220 ms, ease out).
  const animate = useMotionEnabled();
  const rise = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!focused) return;
    if (!animate) { rise.set(1); return; }
    rise.set(0);
    rise.set(withTiming(1, { duration: motion.base, easing: motion.ease }));
  }, [animate, focused, rise]);
  const riseStyle = useAnimatedStyle(() => ({ opacity: rise.get(), transform: [{ translateY: (1 - rise.get()) * PAGE_RISE_PX }] }));

  // Values that other screens change (the bottle on Water, the alerts sheet): read again whenever Settings is shown.
  const loadLive = useCallback(async () => {
    const db = await getDb();
    const [b, cut, styles, stop] = await Promise.all([loadBottle(db, userId, Date.now()), getCafCutoff(db, userId), getSavedAlertStyles(db, userId), getStopAfter(db, userId)]);
    setBottle(b);
    setCafCut(cut);
    const sum = alertsSummary(styles, stop);
    setAlertsValue(sum.key === 'normal' ? t('remSheet.summary.normal') : t(`remSheet.summary.${sum.key}`, { ...sum, stop: t(`remSheet.stopShort.${sum.stop}`) }));
  }, [t, userId]);
  useEffect(() => {
    if (!focused) return undefined;
    const reload = () => void Promise.resolve().then(loadLive).catch(() => undefined);
    reload();
    const offR = onRemindersChanged(reload);
    const offW = onWaterChanged(reload);
    return () => { offR(); offW(); };
  }, [focused, loadLive]);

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
      setAlarmOn(await getAlarmStyle(db, userId));
      setCopyOn(await getCopyButtons(db, userId));
      setShoreOn(await getShoreAnim(db, userId));
      setRecovery(await readRecoveryDiagnostic());
      setCheckInOn(await getCheckInEnabled(db, userId));
      setSlotsOffState(await getSlotsOff(db, userId));
      setAiOnState(await getAiOn(db, userId));
      setSync(await getSyncStatus(db, userId));
      const profile = await getProfile(db, userId);
      if (profile?.name) { setNameDraft(profile.name); setSavedName(profile.name); }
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

  // Vibrate on silent: each reminder also gets a quiet alarm that vibrates when the phone is on silent.
  async function toggleShore(next: boolean) {
    setShoreOn(next);
    await setShoreAnim(await getDb(), userId, next);
    emitShoreAnim(next);
  }

  async function toggleCopy(next: boolean) {
    setCopyOn(next);
    await setCopyButtons(await getDb(), userId, next);
    emitCopyButtons(next);
  }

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

  // My water bottle: the bottle sheet at its size step; an open bottle takes the new size too.
  async function saveBottle(size: number) {
    setSheet(null);
    const saved = await saveBottleSize(await getDb(), userId, size, bottle?.open ?? null);
    if (!saved) return;
    emitWaterChanged();
    toast({ message: t('waterScreen.bottle.sizeSaved', { ml: saved }), kind: 'success' });
  }

  async function saveCafCut(time: string) {
    setCafCut(time);
    await setCafCutoff(await getDb(), userId, time);
  }

  // Daily Log Next's Theme sheet: picking a theme saves it, closes the sheet and goes back to the top of the page.
  function pickTheme(name: Parameters<typeof prefs.setThemeName>[0]) {
    prefs.setThemeName(name);
    setSheet(null);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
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

  // Daily Log Next's sign out: the first tap arms it for 4 seconds ("Tap again to confirm"), the second signs out.
  useEffect(() => {
    if (!signOutArmed) return undefined;
    const timer = setTimeout(() => setSignOutArmed(false), SIGN_OUT_ARM_MS);
    return () => clearTimeout(timer);
  }, [signOutArmed]);
  function tapSignOut() {
    if (!signOutArmed) { setSignOutArmed(true); return; }
    setSignOutArmed(false);
    onBeforeSignOut();
    void signOut();
  }

  // Your name is saved when typing stops (leaving the box or Done); an empty box keeps the old name.
  async function saveName() {
    const next = cleanName(nameDraft);
    if (!next || next === savedName) return;
    setSavedName(next);
    setNameDraft(next);
    await saveProfile(await getDb(), userId, { name: next });
    toast({ message: t('settingsPage.nameSaved'), kind: 'success' });
  }

  const languageLabel = LANGUAGES.find((l) => l.code === prefs.language)?.label ?? prefs.language;
  const syncWord = sync ? t(sync.pending > 0 ? 'sync.waiting' : 'sync.synced') : '';
  // Rows follow Daily Log Next: a title and a value, with a small line only where it shows one (sub). The longer
  // description is still searched and read out to screen readers.
  const rows = useMemo<Row[]>(() => [
    { group: 'account', key: 'who', kind: 'custom', title: email || name || t('settingsPage.account'), description: t('settingsPage.syncHelp'), value: syncWord, icon: Icons.User, iconColor: 'catMood', right: <View testID="set-sync"><KitText size="label" tone="text2">{syncWord}</KitText></View> },
    { group: 'account', key: 'lock', kind: 'link', title: t('lockSettings.title'), description: t('lockSettings.rowHelp'), value: lockOn ? t('common.on') : t('common.off'), icon: Icons.Lock, iconColor: 'catBody', onPress: () => setSheet('lock') },
    { group: 'about', key: 'version', kind: 'link', chevron: false, title: t('settings.version'), description: t('app.name'), value: versionText, icon: Icons.Info, iconColor: 'catBody', onPress: tapVersion },
    { group: 'account', key: 'signOut', kind: 'link', chevron: false, danger: signOutArmed, title: t('settings.signOut'), description: t('settings.signOutHelp'), value: t(signOutArmed ? 'settingsPage.signOutArm' : 'settingsPage.signOutIdle'), icon: Icons.User, onPress: tapSignOut },
    { group: 'account', key: 'delete', kind: 'link', danger: true, title: t('deleteAccount.row'), description: t('deleteAccount.rowHelp'), sub: t('deleteAccount.rowHelp'), icon: Icons.Trash, onPress: () => setDel({ open: true, code: newDeleteCode() }) },
    { group: 'profile', key: 'name', kind: 'custom', title: t('settingsPage.yourName'), description: t('settingsPage.nameHelp'), value: nameDraft, icon: Icons.User, iconColor: 'catMood', right: <InlineField label={t('settingsPage.yourName')} value={nameDraft} onChangeText={setNameDraft} onDone={() => void saveName()} placeholder={t('settingsPage.namePlaceholder')} maxLength={NAME_MAX} testID="set-name-input" /> },
    { group: 'profile', key: 'plan', kind: 'link', title: t('settingsPage.plan'), description: t('settingsPage.planHelp'), value: t('settingsPage.planValue'), icon: Icons.Target, iconColor: 'catMove', onPress: openOnboardingRedo },
    { group: 'water', key: 'goal', kind: 'custom', title: t('settingsPage.dailyGoal'), description: t('settingsWater.goalHelp'), sub: t('settingsPage.goalSub'), value: t('settingsWater.goalValue', { ml: schedule.goalMl }), icon: Icons.Drop, iconColor: 'water', right: (
      <Stepper label={t('settingsPage.dailyGoal')} value={schedule.goalMl} step={GOAL_STEP} min={GOAL_MIN} max={GOAL_MAX} format={(ml) => t('settingsWater.goalValue', { ml })} onChange={(v) => void savePlan({ ...schedule, goalMl: stepGoal(schedule.goalMl, v > schedule.goalMl ? 1 : -1) })} testID="set-goal-stepper" />
    ) },
    { group: 'water', key: 'wake', kind: 'link', title: t('settingsWater.wake'), description: t('settingsWater.wakeHelp'), value: schedule.wake, icon: Icons.Sun, iconColor: 'water', onPress: () => setPicker('wake') },
    { group: 'water', key: 'sleep', kind: 'link', title: t('settingsWater.sleep'), description: t('settingsWater.sleepHelp'), value: schedule.sleep, icon: Icons.Moon, iconColor: 'water', onPress: () => setPicker('sleep') },
    ...LINK_MEALS.map((m): Row => ({ group: 'water', key: `meal-${m}`, kind: 'link', title: t(`reminders.meal.usual.${m}`), description: t('reminders.meal.usualHelp'), value: meals[m], icon: Icons.ForkKnife, iconColor: 'catFood', onPress: () => setPicker(m) })),
    { group: 'water', key: 'slot', kind: 'link', title: t('settingsWater.slot'), description: t('settingsWater.slotHelp'), value: t('settingsWater.slotValue', { minutes: schedule.slotMinutes }), icon: Icons.Timer, iconColor: 'water', onPress: () => {
      const i = SLOT_OPTIONS.indexOf(schedule.slotMinutes);
      void savePlan({ ...schedule, slotMinutes: SLOT_OPTIONS[(i + 1) % SLOT_OPTIONS.length] });
    } },
    { group: 'water', key: 'stop', kind: 'link', title: t('settingsWater.stop'), description: t('settingsWater.stopHelp'), value: t('settingsWater.stopValue', { hours: schedule.stopHours }), icon: Icons.ClockIcon, iconColor: 'water', onPress: () => {
      void savePlan({ ...schedule, stopHours: schedule.stopHours >= 4 ? 1 : schedule.stopHours + 1 });
    } },
    { group: 'water', key: 'bottle', kind: 'link', title: t('settingsPage.bottle'), description: t('settingsPage.bottleHelp'), value: bottle?.size ? t('waterScreen.mlValue', { ml: bottle.size }) : t('settingsPage.bottleNone'), icon: Icons.Drop, iconColor: 'water', onPress: () => setSheet('bottle') },
    { group: 'water', key: 'units', kind: 'link', title: t('settingsPage.waterSizes'), description: `${t('settings.waterUnits')} ${t('settings.waterUnitsHelp')}`, value: t('water.unitsValue', { glass: units.glass, cup: units.cup, katori: units.katori }), icon: Icons.Bowl, iconColor: 'water', onPress: () => setUnitsOpen(true) },
    { group: 'tracking', key: 'meds', kind: 'link', title: t('track.meds.title'), description: t('track.meds.rowHelp'), value: track.meds.length ? String(track.meds.length) : t('track.none'), icon: Icons.Pill, iconColor: 'catMeds', onPress: () => setTrackOpen('meds') },
    { group: 'tracking', key: 'habits', kind: 'link', title: t('track.habits.title'), description: t('track.habits.rowHelp'), value: track.habits.length ? String(track.habits.length) : t('track.none'), icon: Icons.Star, iconColor: 'accent', onPress: () => setTrackOpen('habits') },
    { group: 'tracking', key: 'cats', kind: 'link', title: t('settingsPage.cats.title'), description: t('settingsPage.cats.intro'), value: customCount(cats.prefs) ? t('settingsPage.cats.rowMine', { count: customCount(cats.prefs) }) : t('settingsPage.cats.rowNone'), icon: Icons.ListChecks, iconColor: 'catFood', onPress: () => setSheet('cats') },
    { group: 'tracking', key: 'caf', kind: 'link', title: t('settingsPage.caf'), description: t('settingsPage.cafSub'), sub: t('settingsPage.cafSub'), value: cafCut, chevron: false, icon: Coffee, iconColor: 'catFood', onPress: () => setPicker('caf') },
    { group: 'look', key: 'theme', kind: 'link', title: t('settings.theme'), description: t('settings.themeHelp'), value: themeRowParts(prefs.mode) === 'name' ? t(`settings.paletteValues.${prefs.themeName}`) : `${t(`settings.paletteValues.${prefs.themeName}`)} · ${t(`settings.themeValues.${prefs.mode}`)}`, icon: Icons.PaletteIcon, iconColor: 'catSleep', onPress: () => setSheet('theme') },
    { group: 'reminders', key: 'alerts', kind: 'link', title: t('alerts.title'), description: t('alerts.rowHelp'), value: alertsValue, icon: Icons.Bell, iconColor: 'catMeds', onPress: () => setSheet('alerts') },
    { group: 'reminders', key: 'remAlarm', kind: 'switch', title: t('reminders.alarm.title'), description: t('reminders.alarm.help'), icon: Icons.Vibrate, iconColor: 'catMeds', checked: alarmOn, onChange: (next) => void toggleAlarm(next) },
    { group: 'reminders', key: 'remList', kind: 'link', title: t('scheduled.title'), description: t('scheduled.help'), icon: Icons.ListChecks, iconColor: 'catMeds', onPress: () => setListOpen(true) },
    { group: 'reminders', key: 'ciOpen', kind: 'link', title: t('checkin.open.title'), description: t('checkin.open.help'), icon: Icons.Heartbeat, iconColor: 'catMood', onPress: () => setCheckInOpen(true) },
    { group: 'tracking', key: 'ai', kind: 'link', title: t('aiSettings.row'), description: t('ai.settingHelp'), value: t(aiOn ? 'aiSettings.on' : 'aiSettings.off'), icon: AiIcon, onPress: () => setAiOpen(true) },
    { group: 'advanced', key: 'shoreAnim', kind: 'switch', title: t('settingsPage.shoreAnim'), description: t('settingsPage.shoreAnimHelp'), icon: Icons.Drop, iconColor: 'catWater', checked: shoreOn, onChange: (next) => void toggleShore(next) },
    { group: 'advanced', key: 'copyButtons', kind: 'switch', title: t('settingsPage.copyButtons'), description: t('settingsPage.copyButtonsHelp'), icon: Icons.CopyIcon, iconColor: 'catBody', checked: copyOn, onChange: (next) => void toggleCopy(next) },
    { group: 'advanced', key: 'waterSound', kind: 'switch', title: t('waterScreen.sound.title'), description: t('waterScreen.sound.help'), icon: Speaker, iconColor: 'catWater', checked: waterSound, onChange: setWaterSound },
    { group: 'advanced', key: 'tilt', kind: 'link', chevron: false, title: t('extras.tilt.title'), description: t('extras.tilt.help'), sub: tiltText(tilt.readout, t), icon: Icons.Timer, iconColor: 'catSleep', onPress: tilt.toggle },
    { group: 'advanced', key: 'weather', kind: 'link', chevron: false, title: t('extras.wx.title'), description: t('extras.wx.help'), value: wxRow.value, icon: CloudIcon, iconColor: 'catWater', onPress: wxRow.press },
    { group: 'look', key: 'language', kind: 'link', title: t('settings.language'), description: t('settings.languageHelp'), value: languageLabel, icon: Icons.Globe, onPress: () => setSheet('language') },
    { group: 'data', key: 'backup', kind: 'link', title: t('backup.row'), description: t('backup.rowHelp'), value: t('settingsPage.backupValue'), icon: Icons.Download, iconColor: 'catBody', onPress: () => setBackupOpen(true) },
    { group: 'look', key: 'text', kind: 'link', chevron: false, title: t('settings.textSize'), description: t('settings.textSizeHelp'), value: t(`settings.textValues.${prefs.textScale}`), icon: Icons.PencilSimple, iconColor: 'catBody', onPress: () => prefs.setTextScale(nextTextScale(prefs.textScale)) },
    { group: 'advanced', key: 'contrast', kind: 'switch', title: t('settings.contrast'), description: t('settings.contrastHelp'), icon: Icons.Sun, checked: prefs.highContrast, onChange: (next) => prefs.setHighContrast(next) },
    { group: 'advanced', key: 'haptics', kind: 'switch', title: t('settings.haptics'), description: t('settings.hapticsHelp'), icon: Icons.Vibrate, iconColor: 'catMove', checked: prefs.haptics, onChange: (next) => prefs.setHaptics(next) },
    { group: 'about', key: 'feedback', kind: 'link', title: t('feedback.row'), description: t('feedback.rowHelp'), value: t('settingsPage.feedbackValue'), icon: Icons.NoteIcon, iconColor: 'catMood', onPress: () => setFeedbackOpen(true) },
    { group: 'about', key: 'about', kind: 'link', title: t('settings.about'), description: t('settings.aboutHelp'), icon: Icons.Leaf, onPress: () => RNAlert.alert(t('app.name'), t('app.tagline')) },
    { group: 'advanced', key: 'recovery', kind: 'info', title: t('recovery.last'), description: recoveryLine(recovery, t), sub: recoveryLine(recovery, t), icon: Icons.Info },
    { group: 'advanced', key: 'widgetTap', kind: 'info', title: t('widget.tap.title'), description: lastTapLine(lastTap, t), sub: lastTapLine(lastTap, t), icon: Icons.Info },
  ], [name, email, t, syncWord, bottle, cafCut, alertsValue, cats.prefs, signOutArmed, nameDraft, savedName, schedule, meals, units, alarmOn, copyOn, shoreOn, userId, lastTap, checkInOn, slotsOff, prefs, lockOn, languageLabel, aiOn, recovery, version, versionText, versionTaps, wxRow.value, tilt.readout]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim().toLocaleLowerCase();
  const shown = q ? rows.filter((r) => `${r.title} ${r.description ?? ''} ${r.sub ?? ''} ${r.note ?? ''} ${r.value ?? ''}`.toLocaleLowerCase().includes(q)) : rows;

  const advanced = shown.filter((r) => r.group === 'advanced');

  const drawRow = (r: Row) => {
    const common = { title: r.title, description: r.sub, hint: r.description, icon: r.icon, iconColor: r.iconColor, danger: r.danger, testID: `set-${r.key}` };
    const row = r.kind === 'switch' ? <SettingsRow key={r.key} {...common} kind="switch" checked={r.checked} onChange={r.onChange} />
      : r.kind === 'info' ? <SettingsRow key={r.key} {...common} kind="custom" right={null} />
        : r.kind === 'custom' ? <SettingsRow key={r.key} {...common} kind="custom" right={r.right} />
          : <SettingsRow key={r.key} {...common} value={r.value} chevron={r.chevron} onPress={r.onPress} />;
    return r.note ? [row, <SettingsNote key={`${r.key}-note`} text={r.note} testID={`set-${r.key}-note`} />] : [row];
  };

  return (
    <ScrollView ref={scrollRef} style={{ backgroundColor: theme.colors.bg }} contentContainerStyle={[styles.root, { backgroundColor: theme.colors.bg, paddingTop: insets.top }]} keyboardShouldPersistTaps="handled">
      <Animated.View style={riseStyle} testID="settings-page">
      <PageHeader title={t('settings.title')} right={<IconButton icon={Icons.X} variant="plain" label={t('settingsPage.close')} onPress={leave} testID="set-close" />} />
      <View style={styles.search}>
        <SearchField label={t('settings.search')} value={query} onChange={setQuery} placeholder={t('settings.search')} clearLabel={t('common.clear')} testID="settings-search" />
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
            {list.length ? <SettingsGroup dense title={t(`settings.sections.${group}`)} testID={`set-group-${group}`}>{list.flatMap(drawRow)}</SettingsGroup> : null}
          </View>
        );
      })}
      {advanced.length ? (
        <SettingsGroup dense lineInset="full" title={t('settings.sections.advanced')} testID="set-group-advanced">
          {q ? null : (
            <SettingsRow
              kind="custom"
              title={t('settings.advanced')}
              value={t('settings.advancedCount', { count: advanced.length })}
              icon={Icons.GearSix}
              iconColor="text2"
              onPress={() => setAdvOpen(!advOpen)}
              right={<View style={styles.open}><KitText size="label" tone="text2">{t('settings.advancedCount', { count: advanced.length })}</KitText><OpenCaret open={advOpen} animate={animate} /></View>}
              testID="set-advanced"
            />
          )}
          {q || advOpen ? (
            // Daily Log Next's .set-fold: the open rows sit on the second surface colour, under a full-width line.
            <View style={{ backgroundColor: theme.colors.surface2 }} testID="set-advanced-fold">
              {advanced.flatMap(drawRow).map((row, i) => (
                <View key={row.key ?? i}>
                  {i > 0 && row.type !== SettingsNote ? <View style={[styles.foldLine, { backgroundColor: theme.colors.line }]} /> : null}
                  {row}
                </View>
              ))}
            </View>
          ) : null}
        </SettingsGroup>
      ) : null}
      {shown.length === 0 ? <KitText tone="text2" align="center">{t('settingsPage.noMatch', { query: query.trim() })}</KitText> : null}
      <KitText size="label" tone="text3" align="center" style={styles.note}>{t('settings.notMedical')}</KitText>
      </Animated.View>

      {picker ? (
        <DateTimePicker
          value={toDate(picker === 'wake' ? schedule.wake : picker === 'sleep' ? schedule.sleep : picker === 'caf' ? cafCut : meals[picker])}
          mode="time"
          is24Hour
          onChange={(_, date) => {
            const field = picker;
            setPicker(null);
            if (!date) return;
            if (field === 'caf') void saveCafCut(formatTime(date));
            else if (field === 'wake' || field === 'sleep') void savePlan(field === 'wake' ? { ...schedule, wake: formatTime(date) } : { ...schedule, sleep: formatTime(date) });
            else void saveMeal(field, formatTime(date));
          }}
        />
      ) : null}
      <ThemeSheet visible={sheet === 'theme'} themeName={prefs.themeName} mode={prefs.mode} onPick={pickTheme} onMode={prefs.setMode} onClose={() => setSheet(null)} />
      <ChoiceSheet visible={sheet === 'language'} title={t('settings.language')} note={t('settings.languageNote')} onClose={() => setSheet(null)} testID="language-sheet" groups={[{ label: t('settings.language'), value: prefs.language, options: LANGUAGES.map((l) => ({ value: l.code, label: l.label })), onChange: (v) => prefs.setLanguage(v as LanguageCode) }]} />
      <CategoriesSheet visible={sheet === 'cats'} userId={userId} onClose={() => setSheet(null)} />
      {bottle ? <BottleSheet mode={sheet === 'bottle' ? 'size' : null} bottle={bottle} day={today} onClose={() => setSheet(null)} onSaveSize={(size) => void saveBottle(size)} onLog={() => undefined} onChangeSize={() => undefined} onDrop={() => undefined} /> : null}
      <AlertsSheet visible={sheet === 'alerts'} userId={userId} onClose={() => setSheet(null)} />
      <LockSheet visible={sheet === 'lock'} on={lockOn} onClose={() => setSheet(null)} onPick={pickLock} />
      {lockMode ? <LockScreen mode={lockMode} userId={userId} onDone={lockDone} onCancel={() => setLockMode(null)} /> : null}
      <DeleteAccountSheet visible={del.open} code={del.code} onClose={() => setDel({ open: false, code: '' })} onDelete={confirmDelete} />
      <FeedbackSheet visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} userId={userId} />
      <BackupSheet visible={backupOpen} onClose={() => setBackupOpen(false)} userId={userId} />
      <AiSheet
        visible={aiOpen}
        onClose={() => setAiOpen(false)}
        userId={userId}
        email={email}
        aiOn={aiOn}
        onToggleAi={toggleAi}
        invoke={invoke}
        checkIns={[
          { key: 'ciOn', title: t('checkin.switch.title'), sub: t('checkin.switch.help'), on: checkInOn, onChange: (next) => void toggleCheckIn(next) },
          ...(checkInOn ? [
            { key: 'ciWake', title: t('checkin.deck.settings.wake'), sub: t('checkin.deck.settings.wakeSub'), on: !slotsOff.wake, onChange: (next: boolean) => void toggleSlots(['wake'], next) },
            { key: 'ciMeals', title: t('checkin.deck.settings.meals'), sub: t('checkin.deck.settings.mealsSub'), on: !(slotsOff.breakfast && slotsOff.lunch && slotsOff.dinner), onChange: (next: boolean) => void toggleSlots(['breakfast', 'lunch', 'dinner'], next) },
            { key: 'ciSleep', title: t('checkin.deck.settings.sleep'), sub: t('checkin.deck.settings.sleepSub'), on: !slotsOff.sleep, onChange: (next: boolean) => void toggleSlots(['sleep'], next) },
          ] : []),
        ]}
      />
      <MedsSheet visible={trackOpen === 'meds'} onClose={() => setTrackOpen(null)} userId={userId} today={today} />
      <HabitsSheet visible={trackOpen === 'habits'} onClose={() => setTrackOpen(null)} userId={userId} today={today} />
      <ScheduledRemindersScreen visible={listOpen} userId={userId} onClose={() => setListOpen(false)} />
      <WelcomeScreen visible={checkInOpen} userId={userId} name={name} onClose={() => setCheckInOpen(false)} />
      <GalleryScreen visible={galleryOpen} onClose={() => setGalleryOpen(false)} />
      <WaterUnitsSheet visible={unitsOpen} userId={userId} onClose={() => setUnitsOpen(false)} onSaved={setUnits} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + 24 },
  search: { marginBottom: 16 },
  alert: { marginBottom: 12 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  foldLine: { height: size.line, marginLeft: 16 + size.setIcon + 12 },
  note: { marginTop: 8, paddingHorizontal: 16 },
});

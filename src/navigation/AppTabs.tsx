import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { TabBar, ToastProvider, type TabKey } from '../components/kit';
import { TabBlurTarget } from '../components/kit/TabBar';
import { useTranslation } from 'react-i18next';
import { HomeScreen } from '../screens/HomeScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { MoreScreen } from '../more/MoreScreen';
import { FriendsSheet } from '../social/FriendsSheet';
import { useInviteLink } from '../social/inviteLink';
import { useTodayKey } from '../lib/useTodayKey';
import { AddSheet, type AddTarget } from '../add/AddSheet';
import { UndoToast } from '../components/UndoToast';
import type { LoggedResult } from '../lib/waterActions';
import { usePreferences, useTheme } from '../theme';
import { useReminders, type AlertTarget } from '../reminders';
import { RemindersSheet } from '../reminders/RemindersSheet';
import { AlertsSheet } from '../settings/AlertsSheet';
import { PlansSheet } from '../plans/PlansSheet';
import { FullScreenAsk } from '../settings/FullScreenAsk';
import { useWidgetRefresh } from '../widget/useWidgetRefresh';
import { useWidgetLink } from '../widget/useWidgetLink';
import type { LinkOutcome } from '../widget/link';
import { useCheckInGate } from '../checkin/useCheckInGate';
import { CheckinDeck } from '../checkin/CheckinDeck';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { SleepUndo } from '../welcome/SleepUndo';
import type { Saved } from '../home/saveCards';
import { WaterScreen } from '../water/WaterScreen';
import { useWaterPlop } from '../water/sound';
import { ChatScreen, type ChatUi } from '../ai/ChatScreen';
import { supabaseInvoke } from '../ai/invoke';
import { LockScreen } from '../lock/LockScreen';
import { useAppLock } from '../lock/useAppLock';
import { runWeeklyBackup } from '../backup/weekly';
import { getDb } from '../db';
import { clearPin } from '../lock/pinStore';
import { cancelAccountDeletion, everythingSaved } from '../lib/accountRemote';
import { signOut } from '../lib/auth';
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();
const openHome = () => { if (navigationRef.isReady()) navigationRef.navigate('Home' as never); };
// A tap on an alert can come before the tabs are ready (the app opened from it): wait a moment for them, then go.
const whenReady = (go: () => void, tries = 20) => {
  if (navigationRef.isReady()) go();
  else if (tries > 0) setTimeout(() => whenReady(go, tries - 1), 150);
};
const openSettingsTab = () => { if (navigationRef.isReady()) navigationRef.navigate('Settings' as never); };
const openHomeTab = () => { if (navigationRef.isReady()) navigationRef.navigate('Home' as never); };
const openWaterTab = () => { if (navigationRef.isReady()) navigationRef.navigate('Water' as never); };
function AppTabBar({ state, navigation, plusOpen, onPlus }: BottomTabBarProps & { plusOpen: boolean; onPlus: () => void }) {
  const { t } = useTranslation();
  // Settings opens from More, which stays lit (Daily Log Next litTab).
  const route = state.routes[state.index]?.name as TabKey;
  const current: TabKey = route === 'Settings' ? 'More' : route;
  return <TabBar current={current} onTab={(key) => navigation.navigate(key)} plusOpen={plusOpen} onPlus={onPlus} plusLabel={t('add.open')} tabs={[{ key: 'Home', label: t('tabs.home') }, { key: 'Water', label: t('tabs.water') }, { key: 'History', label: t('tabs.history') }, { key: 'More', label: t('tabs.more') }]} />;
}
type Undo = LoggedResult & { key: number };

export function AppTabs({ name, email, userId, restoreFailed, recoveryWaiting, recoveryNotice, onBeforeSignOut }: { name: string; email?: string; userId: string; restoreFailed: boolean; recoveryWaiting: boolean; recoveryNotice: boolean; onBeforeSignOut: () => void }) {
  const theme = useTheme();
  const prefs = usePreferences();
  const { language } = prefs;
  const { t } = useTranslation();
  useWidgetRefresh(userId, language, prefs.themeName);
  // The water plop plays for a log made anywhere (Daily Log Next's watcher is always mounted).
  useWaterPlop(userId);
  const [sleepUndo, setSleepUndo] = useState<{ saved: Saved[]; dayKey: string; key: number } | null>(null);
  const lock = useAppLock(userId);
  // Signing in again within 7 days cancels a requested account deletion.
  useEffect(() => { void cancelAccountDeletion(); }, [userId]);
  // Once a week, a backup file in the app's own folder (Settings > Backup and restore). It never stops the app.
  useEffect(() => { void getDb().then((db) => runWeeklyBackup(db, userId)).catch(() => undefined); }, [userId]);
  // Forgot PIN: only when every change is saved to the account, remove the lock and sign out.
  const forgotPin = useCallback(async () => {
    if (!(await everythingSaved(userId))) return false;
    await clearPin(userId);
    onBeforeSignOut();
    await signOut();
    return true;
  }, [onBeforeSignOut, userId]);
  const [undo, setUndo] = useState<Undo | null>(null);
  const onLogged = useCallback((result: LoggedResult) => setUndo({ ...result, key: Date.now() }), []);
  // The widget's "Log next sip" button opens the app with a link; log here and show the normal 5-second undo.
  const onLink = useCallback((o: LinkOutcome) => {
    if (o.kind === 'logged') onLogged(o.result);
    else Alert.alert(t('app.name'), t(`widget.notice.${o.reason}`));
  }, [onLogged, t]);
  const closeUndo = useCallback(() => setUndo(null), []);
  // The + sheet lives here so Home's cards can open it on a panel (for example Food for lunch).
  const [add, setAdd] = useState<{ open: boolean; target: AddTarget | null }>({ open: false, target: null });
  const openAdd = useCallback((target?: AddTarget) => setAdd({ open: true, target: target ?? null }), []);
  const closeAdd = useCallback(() => setAdd((a) => ({ ...a, open: false })), []);
  // The + sheet's To-do tile: go Home and open the to-do sheet there.
  const [todosSignal, setTodosSignal] = useState(0);
  const openTodos = useCallback(() => { openHome(); setTodosSignal((n) => n + 1); }, []);
  const [trackSignal, setTrackSignal] = useState<{ which: 'meds' | 'habits'; n: number }>({ which: 'meds', n: 0 });
  const openTrack = useCallback((which: 'meds' | 'habits') => { openHome(); setTrackSignal((s) => ({ which, n: s.n + 1 })); }, []);
  const [updatesSignal, setUpdatesSignal] = useState(0);
  const openUpdates = useCallback(() => { openHome(); setUpdatesSignal((n) => n + 1); }, []);
  // A shell on the Water tab's "Your week": open that day in History.
  const [historyDay, setHistoryDay] = useState<{ key: string; n: number } | null>(null);
  const openHistoryDay = useCallback((key: string) => { setHistoryDay((d) => ({ key, n: (d?.n ?? 0) + 1 })); if (navigationRef.isReady()) navigationRef.navigate('History' as never); }, []);
  // The chat opens over the tabs from the + sheet; the AI may point to the Water screen or Settings.
  const [chat, setChat] = useState<{ open: boolean; text?: string; plan?: boolean; listen?: boolean; key: number }>({ open: false, key: 0 });
  const openChat = useCallback((text?: string) => setChat((c) => ({ open: true, text, key: c.key + 1 })), []);
  // The + sheet's mic: the chat opens already listening.
  const openVoice = useCallback(() => setChat((c) => ({ open: true, listen: true, key: c.key + 1 })), []);
  // Plans: "Start with AI" and "Adjust with AI" open the chat in plan mode with the words in the box, not sent.
  const openPlanChat = useCallback((text: string) => setChat((c) => ({ open: true, text, plan: true, key: c.key + 1 })), []);
  const closeChat = useCallback(() => setChat((c) => ({ ...c, open: false })), []);
  // The Reminders sheet opens over any tab (Home's cards, the + sheet, Settings), as in Daily Log Next; its Alerts row
  // swaps it for the Alerts sheet.
  const [remSheet, setRemSheet] = useState<'reminders' | 'alerts' | null>(null);
  // 'add' (the + sheet's Reminder tile) opens it with the add form first, as Daily Log Next scrolls to it.
  const [remAdd, setRemAdd] = useState(false);
  const openReminders = useCallback((at?: 'add') => { setRemAdd(at === 'add'); setRemSheet('reminders'); }, []);
  const closeRemSheet = useCallback(() => setRemSheet(null), []);
  const openAlerts = useCallback(() => setRemSheet('alerts'), []);
  // A tap on an alert opens its screen, as in Daily Log Next: water and bottle → Water, to-dos → the to-do list,
  // your reminders → Reminders, medicines → Meds. One with no screen (the test alert) opens Home.
  const onAlertTap = useCallback((target: AlertTarget) => whenReady(() => {
    if (target === 'water') openWaterTab();
    else if (target === 'todo') openTodos();
    else if (target === 'reminders') openReminders();
    else if (target === 'meds') openTrack('meds');
    else openHome();
  }), [openTodos, openReminders, openTrack]);
  useReminders(userId, language, onAlertTap);
  // A widget body tap opens Water (water widgets) or the to-do list (To-do widget), the same way an alert tap does.
  useWidgetLink(userId, onLink, onAlertTap);
  const [plansOpen, setPlansOpen] = useState(false);
  // A group invite link (parn://join?code=...) opens the friends board on that invite, over any tab.
  const [invite, setInvite] = useState<{ code: string; n: number } | null>(null);
  useInviteLink(useCallback((code: string) => setInvite((i) => ({ code, n: (i?.n ?? 0) + 1 })), []));
  const today = useTodayKey();
  const openPlans = useCallback(() => setPlansOpen(true), []);
  // The check-in cards never pop up over the + sheet, the chat, a reminders sheet or the lock.
  const gate = useCheckInGate(userId, add.open || chat.open || remSheet !== null || plansOpen || invite !== null || lock.state !== 'open');
  const chatUi: ChatUi = {
    values: { mode: prefs.mode, text_size: prefs.textScale === 'extraLarge' ? 'xlarge' : prefs.textScale, vibration: prefs.haptics ? 'on' : 'off', water_sound: 'off' },
    setUi: (key, value) => {
      if (key === 'mode' && (value === 'system' || value === 'light' || value === 'dark')) prefs.setMode(value);
      else if (key === 'text_size' && (value === 'normal' || value === 'large' || value === 'extraLarge')) prefs.setTextScale(value);
      else if (key === 'vibration') prefs.setHaptics(value === 'on');
    },
  };
  return (
    <ToastProvider>
      <NavigationContainer ref={navigationRef} theme={{ ...DefaultTheme, dark: theme.dark, colors: { ...DefaultTheme.colors, background: theme.colors.background, card: theme.colors.surface, text: theme.colors.text, border: theme.colors.border, primary: theme.colors.primary } }}>
        <Tab.Navigator tabBar={(props) => <AppTabBar {...props} plusOpen={add.open} onPlus={() => openAdd()} />} screenOptions={{ headerShown: false }} screenLayout={({ children }) => <TabBlurTarget>{children}</TabBlurTarget>}>
          <Tab.Screen name="Home">{() => <HomeScreen name={name} userId={userId} restoreFailed={restoreFailed} recoveryWaiting={recoveryWaiting} recoveryNotice={recoveryNotice} onLogged={onLogged} onAdd={openAdd} onOpenWater={openWaterTab} onOpenReminders={openReminders} onOpenAlerts={openAlerts} onOpenPlans={openPlans} onOpenDay={openHistoryDay} invoke={supabaseInvoke} onLogSleep={() => gate.show(2)} onOpenCheckin={(slot) => gate.openDeck(slot, true)} todosSignal={todosSignal} updatesSignal={updatesSignal} trackSignal={trackSignal} />}</Tab.Screen>
          <Tab.Screen name="Water">{() => <WaterScreen userId={userId} onOpenUpdates={openUpdates} onOpenDay={openHistoryDay} />}</Tab.Screen>
          <Tab.Screen name="History">{() => <HistoryScreen userId={userId} openDaySignal={historyDay} onGoToday={openHomeTab} />}</Tab.Screen>
          <Tab.Screen name="More">{() => <MoreScreen userId={userId} onOpenPlans={openPlans} onOpenReminders={openReminders} onOpenDay={openHistoryDay} onOpenSettings={openSettingsTab} />}</Tab.Screen>
          <Tab.Screen name="Settings">{() => <SettingsScreen userId={userId} name={name} email={email} onBeforeSignOut={onBeforeSignOut} invoke={supabaseInvoke} />}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
      <AddSheet visible={add.open} target={add.target} userId={userId} onClose={closeAdd} onLogged={onLogged} onOpenChat={openChat} onOpenVoice={openVoice} onOpenTodos={openTodos} onOpenReminders={openReminders} onOpenCheckIn={() => gate.openDeck(null, true)} onOpenPlans={openPlans} onOpenTrack={openTrack} />
      <RemindersSheet visible={remSheet === 'reminders'} addFirst={remAdd} userId={userId} onClose={closeRemSheet} onOpenAlerts={() => setRemSheet('alerts')} onOpenWaterPlan={openWaterTab} />
      <AlertsSheet visible={remSheet === 'alerts'} userId={userId} onClose={closeRemSheet} />
      {invite ? <FriendsSheet key={invite.n} visible onClose={() => setInvite(null)} userId={userId} today={today} joinCode={invite.code} /> : null}
      <PlansSheet visible={plansOpen} userId={userId} onClose={() => setPlansOpen(false)} onOpenChat={openPlanChat} />
      <ChatScreen key={chat.key} visible={chat.open} userId={userId} firstText={chat.plan ? undefined : chat.text} prefill={chat.plan ? chat.text : undefined} plan={chat.plan} listen={chat.listen} ui={chatUi} invoke={supabaseInvoke} onClose={closeChat} onOpenWater={() => { closeChat(); openWaterTab(); }} onOpenSettings={() => { closeChat(); openSettingsTab(); }} />
      <WelcomeScreen visible={gate.open && lock.state === 'open'} userId={userId} name={name} startAt={gate.at} onClose={gate.close} onSaved={(saved, dayKey) => setSleepUndo((u) => ({ saved, dayKey, key: (u?.key ?? 0) + 1 }))} />
      {lock.state === 'open' ? <CheckinDeck request={gate.deck} userId={userId} onClosed={gate.deckClosed} /> : null}
      {sleepUndo ? <SleepUndo key={sleepUndo.key} userId={userId} dayKey={sleepUndo.dayKey} saved={sleepUndo.saved} /> : null}
      {lock.state === 'open' && !gate.open ? <FullScreenAsk userId={userId} /> : null}
      {undo ? <UndoToast key={undo.key} logId={undo.log.id} userId={userId} ml={undo.ml} slowDown={undo.slowDown} bottle={undo.bottle} onDone={closeUndo} /> : null}
      {lock.state === 'checking' ? <View testID="lock-cover" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: theme.colors.bg }} /> : null}
      {lock.state === 'locked' ? <LockScreen mode="unlock" userId={userId} onDone={lock.unlock} onForgot={forgotPin} /> : null}
    </ToastProvider>
  );
}

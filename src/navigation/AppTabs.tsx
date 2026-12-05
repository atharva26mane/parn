import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { HomeScreen } from '../screens/HomeScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AddWaterSheet } from '../components/AddWaterSheet';
import { PlusMenu, type PlusTile } from '../components/PlusMenu';
import { PlusButton } from '../components/ui/PlusButton';
import { Icon } from '../icons';
import { PlanScreen } from '../screens/PlanScreen';
import { WeeklyStoryScreen } from '../screens/WeeklyStoryScreen';
import { LockScreen } from '../lock/LockScreen';
import { useAppLock } from '../lock/useAppLock';
import { clearPin } from '../lock/pin';
import { cancelAccountDeletion } from '../lib/account';
import { signOut } from '../lib/auth';
import { AddTodoSheet } from '../components/AddTodoSheet';
import { AddFoodSheet } from '../components/AddFoodSheet';
import { AddSupplementSheet } from '../components/AddSupplementSheet';
import { AddNoteSheet } from '../components/AddNoteSheet';
import type { FoodMode } from '../components/FoodModeChips';
import { AddActivitySheet } from '../components/AddActivitySheet';
import { AddBodySheet } from '../components/AddBodySheet';
import { AddReminderSheet } from '../components/AddReminderSheet';
import { resyncCustomReminders } from '../reminders/customSync';
import { UndoToast } from '../components/UndoToast';
import type { LoggedResult } from '../lib/waterActions';
import { usePreferences, useTheme } from '../theme';
import { useReminders } from '../reminders';
import { useWidgetRefresh } from '../widget/useWidgetRefresh';
import { useWidgetLink } from '../widget/useWidgetLink';
import type { LinkOutcome } from '../widget/link';
import { useCheckInGate } from '../checkin/useCheckInGate';
import { CheckInScreen } from '../screens/CheckInScreen';
import { AiChatScreen } from '../screens/AiChatScreen';
import { MealCheckInSheet } from '../components/MealCheckInSheet';
import { useMealGate } from '../checkin/useMealGate';
import { AiFab } from '../components/ui/AiFab';
const Tab = createBottomTabNavigator();
const TABS = { Home: { label: 'tabs.home', icon: 'home' }, Plan: { label: 'tabs.plan', icon: 'plan' }, History: { label: 'tabs.history', icon: 'history' }, Settings: { label: 'tabs.settings', icon: 'you' } } as const;
const navigationRef = createNavigationContainerRef();
// A tap on a reminder opens the Home tab, where the Next sip card is.
const openHome = () => { if (navigationRef.isReady()) navigationRef.navigate('Home' as never); };
function TabBar({ state, navigation, userId, onLogged }: any) { const { t } = useTranslation(); const theme = useTheme(); const insets = useSafeAreaInsets(); const [menuOpen, setMenuOpen] = useState(false); const [todoOpen, setTodoOpen] = useState(false); const [foodMode, setFoodMode] = useState<FoodMode | null>(null); const [activityOpen, setActivityOpen] = useState(false); const [bodyOpen, setBodyOpen] = useState(false); const [reminderOpen, setReminderOpen] = useState(false); const [addOpen, setAddOpen] = useState(false); const tabs = state.routes.map((route: any, index: number) => { const meta = TABS[route.name as keyof typeof TABS]; const selected = state.index === index; const color = selected ? theme.colors.primary : theme.colors.muted; return <Pressable key={route.key} onPress={() => navigation.navigate(route.name)} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={t(meta.label)} style={styles.tab}><View style={[styles.pill, { backgroundColor: selected ? theme.colors.primarySoft : 'transparent' }]}><Icon name={meta.icon} size={24} color={color} filled={selected} /><Text style={{ color, fontSize: theme.font('caption'), fontWeight: selected ? '700' : '500' }} numberOfLines={1}>{t(meta.label)}</Text></View></Pressable>; }); return <><View style={[styles.bar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, paddingBottom: insets.bottom }]}>{tabs.slice(0, 2)}<View style={styles.tab}><PlusButton onPress={() => setMenuOpen(true)} accessibilityLabel={t('add.open')} /></View>{tabs.slice(2)}</View><PlusMenu visible={menuOpen} onClose={() => setMenuOpen(false)} available={['water', 'food', 'body', 'activity', 'todo', 'reminder']} onPick={(tile: PlusTile) => { setMenuOpen(false); if (tile === 'water') setAddOpen(true); if (tile === 'todo') setTodoOpen(true); if (tile === 'food') setFoodMode('food'); if (tile === 'activity') setActivityOpen(true); if (tile === 'body') setBodyOpen(true); if (tile === 'reminder') setReminderOpen(true); }} /><AddReminderSheet visible={reminderOpen} userId={userId} onClose={() => setReminderOpen(false)} /><AddBodySheet visible={bodyOpen} userId={userId} onClose={() => setBodyOpen(false)} /><AddActivitySheet visible={activityOpen} userId={userId} onClose={() => setActivityOpen(false)} /><AddFoodSheet visible={foodMode === 'food'} userId={userId} onClose={() => setFoodMode((m) => (m === 'food' ? null : m))} onSwitch={setFoodMode} /><AddSupplementSheet visible={foodMode === 'supplement'} userId={userId} onClose={() => setFoodMode((m) => (m === 'supplement' ? null : m))} onSwitch={setFoodMode} /><AddNoteSheet visible={foodMode === 'note'} userId={userId} onClose={() => setFoodMode((m) => (m === 'note' ? null : m))} onSwitch={setFoodMode} /><AddTodoSheet visible={todoOpen} userId={userId} onClose={() => setTodoOpen(false)} /><AddWaterSheet visible={addOpen} userId={userId} onClose={() => setAddOpen(false)} onLogged={onLogged} /></>; }
type Undo = LoggedResult & { key: number };

export function AppTabs({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onBeforeSignOut }: { name: string; userId: string; restoreFailed: boolean; recoveryWaiting: boolean; recoveryNotice: boolean; onBeforeSignOut: () => void }) {
  const theme = useTheme();
  const { language } = usePreferences();
  const { t } = useTranslation();
  useReminders(userId, language, openHome);
  useWidgetRefresh(userId, language);
  const gate = useCheckInGate(userId);
  const mealGate = useMealGate(userId);
  const lock = useAppLock(userId);
  // Signing in again within 7 days cancels a requested account deletion.
  useEffect(() => { void cancelAccountDeletion(); }, [userId]);
  // Reminders synced from another sign-in, or one-offs that passed, are brought up to date on start.
  useEffect(() => { void resyncCustomReminders(userId).catch(() => undefined); }, [userId]);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const onLogged = useCallback((result: LoggedResult) => setUndo({ ...result, key: Date.now() }), []);
  // The widget's "Log next sip" button opens the app with a link; log here and show the normal 5-second undo.
  const onLink = useCallback((o: LinkOutcome) => {
    if (o.kind === 'logged') onLogged(o.result);
    else Alert.alert(t('app.name'), t(`widget.notice.${o.reason}`));
  }, [onLogged, t]);
  useWidgetLink(userId, onLink);
  const closeUndo = useCallback(() => setUndo(null), []);
  return (
    <>
      <NavigationContainer ref={navigationRef} theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: theme.colors.background, card: theme.colors.surface, text: theme.colors.text, border: theme.colors.border, primary: theme.colors.primary } }}>
        <Tab.Navigator tabBar={(props) => <TabBar {...props} userId={userId} onLogged={onLogged} />} screenOptions={{ headerShown: false }}>
          <Tab.Screen name="Home">{() => <HomeScreen name={name} userId={userId} restoreFailed={restoreFailed} recoveryWaiting={recoveryWaiting} recoveryNotice={recoveryNotice} onLogged={onLogged} onSeeAllTodos={() => { if (navigationRef.isReady()) navigationRef.navigate('Plan' as never); }} />}</Tab.Screen>
          <Tab.Screen name="Plan">{() => <PlanScreen userId={userId} language={language} />}</Tab.Screen>
          <Tab.Screen name="History">{() => <HistoryScreen userId={userId} />}</Tab.Screen>
          <Tab.Screen name="Settings">{() => <SettingsScreen userId={userId} name={name} onBeforeSignOut={onBeforeSignOut} />}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
      <AiFab bottom={insets.bottom + 68 + 16} accessibilityLabel={t('ai.open')} onPress={() => setAiOpen(true)} />
      <AiChatScreen visible={aiOpen} userId={userId} language={language} onClose={() => setAiOpen(false)} />
      {gate.open ? null : <MealCheckInSheet meal={mealGate.meal} userId={userId} onClose={mealGate.close} onLogged={onLogged} />}
      <CheckInScreen visible={gate.open} userId={userId} name={name} onClose={gate.close} onGoHome={openHome} />
      {undo ? <UndoToast key={undo.key} logId={undo.log.id} userId={userId} ml={undo.ml} slowDown={undo.slowDown} onDone={closeUndo} /> : null}
      <WeeklyStoryScreen userId={userId} blocked={gate.open || lock.locked} />
      <LockScreen mode="unlock" visible={lock.locked} userId={userId} onDone={lock.unlock} onForgot={() => { onBeforeSignOut(); void clearPin(userId).finally(() => signOut()); }} />
    </>
  );
}
const styles = StyleSheet.create({ bar: { minHeight: 68, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1 }, tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' }, pill: { minWidth: 60, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 18, alignItems: 'center', gap: 2 }, add: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 4, marginTop: -28 } });

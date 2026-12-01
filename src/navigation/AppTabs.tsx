import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { HomeScreen } from '../screens/HomeScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { TasksScreen } from '../screens/TasksScreen';
import { onUndoOffer } from '../lib/undoBus';
import { AddSheet } from '../components/AddSheet';
import { FeedbackBurst } from '../components/FeedbackBurst';
import { LogUndoToast } from '../components/LogUndoToast';
import { QuickMenuScreen } from '../screens/QuickMenuScreen';
import type { LoggedItem } from '../lib/dailyActions';
import { UndoToast } from '../components/UndoToast';
import type { LoggedResult } from '../lib/waterActions';
import { usePreferences, useTheme } from '../theme';
import { useReminders } from '../reminders';
import { useWidgetRefresh } from '../widget/useWidgetRefresh';
import { useWidgetLink } from '../widget/useWidgetLink';
import type { LinkOutcome } from '../widget/link';
import { useCheckInGate } from '../checkin/useCheckInGate';
import { CheckInScreen } from '../screens/CheckInScreen';
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();
// A tap on a reminder opens the Home tab, where the Next sip card is.
const openHome = () => { if (navigationRef.isReady()) navigationRef.navigate('Home' as never); };
function TabBar({ state, navigation, onAdd }: any) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const labels: Record<string, string> = { Home: t('tabs.home'), History: t('tabs.history'), Tasks: t('tabs.tasks'), Profile: t('tabs.profile') };
  const tab = (route: any, index: number) => (
    <Pressable key={route.key} onPress={() => navigation.navigate(route.name)} accessibilityRole="tab" accessibilityState={{ selected: state.index === index }} accessibilityLabel={labels[route.name]} style={styles.tab}>
      <Text style={{ color: state.index === index ? theme.colors.primary : theme.colors.muted, fontSize: theme.font('caption'), fontWeight: state.index === index ? '800' : '500' }}>{state.index === index ? `• ${labels[route.name]}` : labels[route.name]}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.bar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, paddingBottom: insets.bottom }]}>
      {state.routes.slice(0, 2).map((r: any, i: number) => tab(r, i))}
      <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={t('add.open')} style={[styles.add, { backgroundColor: theme.colors.primary, borderColor: theme.colors.surface }]}>
        <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('heading') }}>+</Text>
      </Pressable>
      {state.routes.slice(2, 4).map((r: any, i: number) => tab(r, i + 2))}
    </View>
  );
}
type Undo = LoggedResult & { key: number };
type LogUndo = { item: LoggedItem; key: number };

export function AppTabs({ name, photoUrl, userId, restoreFailed, recoveryWaiting, recoveryNotice, onBeforeSignOut }: { name: string; photoUrl: string | null; userId: string; restoreFailed: boolean; recoveryWaiting: boolean; recoveryNotice: boolean; onBeforeSignOut: () => void }) {
  const theme = useTheme();
  const { language } = usePreferences();
  const { t } = useTranslation();
  useReminders(userId, language, openHome);
  useWidgetRefresh(userId, language);
  const gate = useCheckInGate(userId);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [logUndo, setLogUndo] = useState<LogUndo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuStart, setMenuStart] = useState<'food' | 'supplement' | 'note' | 'todo' | null>(null);
  const openMenu = useCallback((start: 'food' | 'supplement' | 'note' | 'todo' | null) => { setMenuStart(start); setMenuOpen(true); }, []);
  const [customOpen, setCustomOpen] = useState(false);
  const [burst, setBurst] = useState(0);
  // Any log shows its own 5-second undo (only one at a time) and a small animation and haptic.
  const onLogged = useCallback((result: LoggedResult) => { setLogUndo(null); setUndo({ ...result, key: Date.now() }); setBurst((n) => n + 1); }, []);
  const onSaved = useCallback((item: LoggedItem) => { setUndo(null); setLogUndo({ item, key: Date.now() }); setBurst((n) => n + 1); }, []);
  // A delete anywhere offers the 5-second undo here.
  useEffect(() => onUndoOffer((item) => { setUndo(null); setLogUndo({ item, key: Date.now() }); }), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeCustom = useCallback(() => setCustomOpen(false), []);
  const openCustom = useCallback(() => setCustomOpen(true), []);
  // The widget's "Log next sip" button opens the app with a link; log here and show the normal 5-second undo.
  const onLink = useCallback((o: LinkOutcome) => {
    if (o.kind === 'logged') onLogged(o.result);
    else Alert.alert(t('app.name'), t(`widget.notice.${o.reason}`));
  }, [onLogged, t]);
  useWidgetLink(userId, onLink);
  const closeUndo = useCallback(() => setUndo(null), []);
  const closeLogUndo = useCallback(() => setLogUndo(null), []);
  return (
    <>
      <NavigationContainer ref={navigationRef} theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: theme.colors.background, card: theme.colors.surface, text: theme.colors.text, border: theme.colors.border, primary: theme.colors.primary } }}>
        <Tab.Navigator tabBar={(props) => <TabBar {...props} onAdd={() => openMenu(null)} />} screenOptions={{ headerShown: false }}>
          <Tab.Screen name="Home">{() => <HomeScreen name={name} userId={userId} restoreFailed={restoreFailed} recoveryWaiting={recoveryWaiting} recoveryNotice={recoveryNotice} onLogged={onLogged} onCustomWater={openCustom} onQuickAdd={openMenu} onSeeAllTasks={() => navigationRef.isReady() && navigationRef.navigate('Tasks' as never)} />}</Tab.Screen>
          <Tab.Screen name="History">{() => <HistoryScreen userId={userId} />}</Tab.Screen>
          <Tab.Screen name="Tasks">{() => <TasksScreen userId={userId} onAdd={() => openMenu('todo')} />}</Tab.Screen>
          <Tab.Screen name="Profile">{() => <ProfileScreen userId={userId} name={name} photoUrl={photoUrl} onBeforeSignOut={onBeforeSignOut} />}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
      <CheckInScreen visible={gate.open} userId={userId} name={name} onClose={gate.close} onGoHome={openHome} />
      <QuickMenuScreen visible={menuOpen} userId={userId} onClose={closeMenu} onWaterLogged={onLogged} onSaved={onSaved} onCustomWater={openCustom} start={menuStart} />
      <AddSheet visible={customOpen} userId={userId} onClose={closeCustom} onLogged={onLogged} />
      {logUndo ? <LogUndoToast key={logUndo.key} item={logUndo.item} userId={userId} onDone={closeLogUndo} /> : null}
      <FeedbackBurst userId={userId} trigger={burst} />
      {undo ? <UndoToast key={undo.key} logId={undo.log.id} userId={userId} ml={undo.ml} slowDown={undo.slowDown} onDone={closeUndo} /> : null}
    </>
  );
}
const styles = StyleSheet.create({ bar: { minHeight: 68, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1 }, tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' }, add: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 4, marginTop: -28 } });

import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { TabBar, ToastProvider, type TabKey } from '../components/kit';
import { useTranslation } from 'react-i18next';
import { HomeScreen } from '../screens/HomeScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AddSheet } from '../components/AddSheet';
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
function AppTabBar({ state, navigation, userId, onLogged }: BottomTabBarProps & { userId: string; onLogged: (r: LoggedResult) => void }) {
  const { t } = useTranslation();
  const [addOpen, setAddOpen] = useState(false);
  const current = state.routes[state.index]?.name as TabKey;
  return (
    <>
      <TabBar current={current} onTab={(key) => navigation.navigate(key)} plusOpen={addOpen} onPlus={() => setAddOpen(true)} plusLabel={t('add.open')} tabs={[{ key: 'Home', label: t('tabs.home') }, { key: 'History', label: t('tabs.history') }, { key: 'Settings', label: t('tabs.settings') }]} />
      <AddSheet visible={addOpen} userId={userId} onClose={() => setAddOpen(false)} onLogged={onLogged} />
    </>
  );
}
type Undo = LoggedResult & { key: number };

export function AppTabs({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onBeforeSignOut }: { name: string; userId: string; restoreFailed: boolean; recoveryWaiting: boolean; recoveryNotice: boolean; onBeforeSignOut: () => void }) {
  const theme = useTheme();
  const { language } = usePreferences();
  const { t } = useTranslation();
  useReminders(userId, language, openHome);
  useWidgetRefresh(userId, language);
  const gate = useCheckInGate(userId);
  const [undo, setUndo] = useState<Undo | null>(null);
  const onLogged = useCallback((result: LoggedResult) => setUndo({ ...result, key: Date.now() }), []);
  // The widget's "Log next sip" button opens the app with a link; log here and show the normal 5-second undo.
  const onLink = useCallback((o: LinkOutcome) => {
    if (o.kind === 'logged') onLogged(o.result);
    else Alert.alert(t('app.name'), t(`widget.notice.${o.reason}`));
  }, [onLogged, t]);
  useWidgetLink(userId, onLink);
  const closeUndo = useCallback(() => setUndo(null), []);
  return (
    <ToastProvider>
      <NavigationContainer ref={navigationRef} theme={{ ...DefaultTheme, dark: theme.dark, colors: { ...DefaultTheme.colors, background: theme.colors.background, card: theme.colors.surface, text: theme.colors.text, border: theme.colors.border, primary: theme.colors.primary } }}>
        <Tab.Navigator tabBar={(props) => <AppTabBar {...props} userId={userId} onLogged={onLogged} />} screenOptions={{ headerShown: false }}>
          <Tab.Screen name="Home">{() => <HomeScreen name={name} userId={userId} restoreFailed={restoreFailed} recoveryWaiting={recoveryWaiting} recoveryNotice={recoveryNotice} onLogged={onLogged} />}</Tab.Screen>
          <Tab.Screen name="History">{() => <HistoryScreen userId={userId} />}</Tab.Screen>
          <Tab.Screen name="Settings">{() => <SettingsScreen userId={userId} name={name} onBeforeSignOut={onBeforeSignOut} />}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
      <CheckInScreen visible={gate.open} userId={userId} name={name} onClose={gate.close} onGoHome={openHome} />
      {undo ? <UndoToast key={undo.key} logId={undo.log.id} userId={userId} ml={undo.ml} slowDown={undo.slowDown} onDone={closeUndo} /> : null}
    </ToastProvider>
  );
}

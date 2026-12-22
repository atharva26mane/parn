import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import NetInfo from '@react-native-community/netinfo';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { useTranslation } from 'react-i18next';

import './src/i18n';
import { configureGoogle } from './src/lib/auth';
import { getDb, lastDatabaseOpen, readRecoveryDiagnostic, retryDatabaseOpen, writeRecoveryDiagnostic } from './src/db';
import { getOnboardingStep } from './src/db/onboarding';
import { supabase } from './src/lib/supabase';
import { restoreIfNeeded } from './src/sync/engine';
import { supabaseRemote } from './src/sync/supabaseRemote';
import { OpeningScreen, SignInScreen } from './src/screens/SignInScreen';
import { clearWidget } from './src/widget/refresh';
import { writeLastTap } from './src/widget/diagnostics';
import { isLogNextLink } from './src/widget/link';
import { dropPendingLink, onWidgetLink, takePendingLink } from './src/widget/linkInbox';
import { rejectPendingWidgetLink } from './src/widget/readiness';
import { makePalette, PreferencesProvider } from './src/theme';
import { MotionProvider } from './src/theme/motion';
import { useBatterySaver } from './src/theme/battery';
import { AppTabs } from './src/navigation/AppTabs';
import { OnboardingScreen } from './src/screens/onboarding/OnboardingScreen';
import { onboardingRedoClosed, onOnboardingRedo } from './src/screens/onboarding/redo';

configureGoogle();

// Before the saved theme is read, the page shows the default look (Forest light), never the phone's white or black.
const BOOT_BG = makePalette('forest', false).bg;

function displayName(session: Session): string {
  const meta = session.user.user_metadata as { full_name?: string; name?: string };
  return meta.full_name ?? meta.name ?? session.user.email ?? '';
}

function DatabaseError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return <View style={styles.error}><Text accessibilityRole="header" style={styles.errorTitle}>{t('recovery.errorTitle')}</Text><Text style={styles.errorCopy}>{t('recovery.errorBody')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('recovery.tryAgain')} onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>{t('recovery.tryAgain')}</Text></Pressable></View>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [dbState, setDbState] = useState<'opening' | 'ready' | 'error'>('opening');
  const [recoveryPending, setRecoveryPending] = useState(false);
  const manualSignOut = useRef(false);
  // Which user's data has been loaded from Supabase (first sign-in on this phone).
  const [restored, setRestored] = useState<{ userId: string; ok: boolean } | null>(null);
  const [onboardingStep, setOnboardingStep] = useState<{ userId: string; step: number | null } | null>(null);
  const userId = session?.user.id ?? null;
  // Parn rule 9: motion stops in battery saver (see src/theme/battery.ts) as well as with the phone's Reduce Motion.
  const batterySaver = useBatterySaver();
  // Settings, My plan, Redo questions: the questionnaire again, over the tabs (they stay as they were).
  const [redo, setRedo] = useState(false);
  useEffect(() => onOnboardingRedo(() => setRedo(true)), []);
  // Fonts load in the background; until then (or if they fail) the phone's own font is used.
  const [fontsLoaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });

  const openDatabase = () => {
    void getDb().then(async () => {
      const prior = await readRecoveryDiagnostic();
      setRecoveryPending(lastDatabaseOpen().recovered || prior?.result === 'waiting');
      setDbState('ready');
    }).catch(() => setDbState('error'));
  };

  useEffect(() => {
    openDatabase();
  }, []);

  useEffect(() => {
    if (!userId || dbState !== 'ready') return;
    let active = true;
    void (async () => {
      let ok = false;
      try {
        const db = await getDb();
        ok = (await restoreIfNeeded(db, supabaseRemote, userId)).ok;
        if (ok && recoveryPending) {
          await writeRecoveryDiagnostic({ at: Date.now(), result: 'restored', reason: 'key_mismatch' });
          setRecoveryPending(false);
        }
      } catch {
        ok = false;
      }
      if (active) setRestored({ userId, ok });
    })();
    return () => {
      active = false;
    };
  }, [dbState, recoveryPending, userId]);

  // A recovered empty database must pull before any screen can run its ordinary push-then-pull
  // sync. On a normal start this listener does nothing; normal sync order is unchanged.
  useEffect(() => {
    if (!userId || !recoveryPending || (restored?.userId === userId && restored.ok)) return;
    return NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void getDb().then((db) => restoreIfNeeded(db, supabaseRemote, userId)).then(async (result) => {
          if (!result.ok) return;
          await writeRecoveryDiagnostic({ at: Date.now(), result: 'restored', reason: 'key_mismatch' });
          setRecoveryPending(false);
          setRestored({ userId, ok: true });
        });
      }
    });
  }, [recoveryPending, restored?.ok, restored?.userId, userId]);

  useEffect(() => {
    if (!userId || restored?.userId !== userId) return;
    let active = true;
    void getDb().then((db) => getOnboardingStep(db, userId)).then((step) => {
      if (active) setOnboardingStep({ userId, step });
    });
    return () => { active = false; };
  }, [restored?.userId, userId]);

  // A widget "Log next sip" tap that arrives before sign-in or setup is finished cannot log: say so in "Last widget tap".
  const ready2 = useRef({ signedIn: false, onboarded: false });
  const isOnboarded = !!userId && onboardingStep?.userId === userId && onboardingStep.step === null;
  useEffect(() => {
    ready2.current = { signedIn: !!userId, onboarded: isOnboarded };
  }, [userId, isOnboarded]);
  useEffect(() => {
    // A cold widget launch arrives before auth and onboarding restore. Do not discard it
    // until those asynchronous states are known; AppTabs will consume it once ready.
    const authResolved = ready && (!userId || onboardingStep?.userId === userId);
    if (!rejectPendingWidgetLink(authResolved, !!userId, isOnboarded)) return;
    const rejectIfUnready = (url: string) => {
      if (!isLogNextLink(url)) return;
      dropPendingLink(); // signed out/onboarding: never log this old tap later, after sign-in
      void writeLastTap({ at: Date.now(), result: 'opened', reason: ready2.current.signedIn ? 'onboarding' : 'signed_out' });
    };
    const waiting = takePendingLink();
    if (waiting) rejectIfUnready(waiting);
    return onWidgetLink(rejectIfUnready);
  }, [isOnboarded, onboardingStep?.userId, ready, userId]);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // A session that disappears without the user signing out means it expired.
      if (event === 'SIGNED_OUT') void clearWidget().catch(() => undefined);
      if (event === 'SIGNED_OUT' && !manualSignOut.current) setExpired(true);
      if (event === 'SIGNED_IN') {
        setExpired(false);
        manualSignOut.current = false;
      }
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loading = dbState !== 'error' && (!ready || dbState !== 'ready' || (!!session && (restored?.userId !== userId || onboardingStep?.userId !== userId)));

  return (
    <GestureHandlerRootView style={styles.root}>
    <SafeAreaProvider>
    <MotionProvider enabled={!batterySaver}>
      <View style={[styles.root, loading ? { backgroundColor: BOOT_BG } : null]}>
      {/* Signed in, the theme draws its own status bar (it follows the app's look). */}
      <StatusBar style={loading ? 'dark' : 'auto'} />
      {dbState === 'error' ? <DatabaseError onRetry={() => { retryDatabaseOpen(); setDbState('opening'); openDatabase(); }} /> : loading ? (
        <OpeningScreen fontsLoaded={fontsLoaded} />
      ) : session ? (
        <PreferencesProvider userId={session.user.id} fontsLoaded={fontsLoaded}>{!recoveryPending && onboardingStep?.step !== null ? <OnboardingScreen
          userId={session.user.id}
          googleName={displayName(session)}
          initialStep={onboardingStep?.step ?? 0}
          onDone={() => setOnboardingStep({ userId: session.user.id, step: null })}
        /> : <AppTabs
            name={displayName(session)}
            email={session.user.email ?? ''}
            userId={session.user.id}
            restoreFailed={restored?.ok === false}
            recoveryWaiting={recoveryPending}
            recoveryNotice={lastDatabaseOpen().recovered && restored?.ok === true}
            onBeforeSignOut={() => {
              manualSignOut.current = true;
            }}
          />}{redo && onboardingStep?.step === null ? <View style={StyleSheet.absoluteFill}><OnboardingScreen
          mode="redo"
          userId={session.user.id}
          googleName={displayName(session)}
          onDone={() => { onboardingRedoClosed(); setRedo(false); }}
        /></View> : null}</PreferencesProvider>
      ) : (
        <SignInScreen notice={expired ? 'sessionExpired' : null} fontsLoaded={fontsLoaded} />
      )}
      </View>
    </MotionProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  error: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  errorTitle: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  errorCopy: { fontSize: 16, textAlign: 'center' },
  retry: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 8, backgroundColor: '#155e75' },
  retryText: { color: '#fff', fontWeight: '700' },
});

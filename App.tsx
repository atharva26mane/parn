import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import './src/i18n';
import { configureGoogle } from './src/lib/auth';
import { getDb } from './src/db';
import { getOnboardingStep } from './src/db/onboarding';
import { supabase } from './src/lib/supabase';
import { restoreIfNeeded } from './src/sync/engine';
import { supabaseRemote } from './src/sync/supabaseRemote';
import { SignInScreen } from './src/screens/SignInScreen';
import { clearWidget } from './src/widget/refresh';
import { writeLastTap } from './src/widget/diagnostics';
import { isLogNextLink } from './src/widget/link';
import { dropPendingLink, onWidgetLink, takePendingLink } from './src/widget/linkInbox';
import { rejectPendingWidgetLink } from './src/widget/readiness';
import { PreferencesProvider } from './src/theme';
import { AppTabs } from './src/navigation/AppTabs';
import { OnboardingScreen } from './src/screens/onboarding/OnboardingScreen';

configureGoogle();

function displayName(session: Session): string {
  const meta = session.user.user_metadata as { full_name?: string; name?: string };
  return meta.full_name ?? meta.name ?? session.user.email ?? '';
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const manualSignOut = useRef(false);
  // Which user's data has been loaded from Supabase (first sign-in on this phone).
  const [restored, setRestored] = useState<{ userId: string; ok: boolean } | null>(null);
  const [onboardingStep, setOnboardingStep] = useState<{ userId: string; step: number | null } | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      let ok = false;
      try {
        const db = await getDb();
        ok = (await restoreIfNeeded(db, supabaseRemote, userId)).ok;
      } catch {
        ok = false;
      }
      if (active) setRestored({ userId, ok });
    })();
    return () => {
      active = false;
    };
  }, [userId]);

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

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
      <StatusBar style="auto" />
      {!ready || (session && (restored?.userId !== userId || onboardingStep?.userId !== userId)) ? (
        <ActivityIndicator style={styles.center} />
      ) : session ? (
        <PreferencesProvider userId={session.user.id}>{onboardingStep?.step !== null ? <OnboardingScreen
          userId={session.user.id}
          googleName={displayName(session)}
          initialStep={onboardingStep?.step ?? 0}
          onDone={() => setOnboardingStep({ userId: session.user.id, step: null })}
        /> : <AppTabs
            name={displayName(session)}
            userId={session.user.id}
            restoreFailed={restored?.ok === false}
            onBeforeSignOut={() => {
              manualSignOut.current = true;
            }}
          />}</PreferencesProvider>
      ) : (
        <SignInScreen notice={expired ? 'sessionExpired' : null} />
      )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1 },
});

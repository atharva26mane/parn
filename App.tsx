import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';

import './src/i18n';
import { configureGoogle } from './src/lib/auth';
import { supabase } from './src/lib/supabase';
import { HomeScreen } from './src/screens/HomeScreen';
import { SignInScreen } from './src/screens/SignInScreen';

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

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // A session that disappears without the user signing out means it expired.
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
    <SafeAreaView style={styles.root}>
      <StatusBar style="auto" />
      {!ready ? (
        <ActivityIndicator style={styles.center} />
      ) : session ? (
        <HomeScreen
          name={displayName(session)}
          onBeforeSignOut={() => {
            manualSignOut.current = true;
          }}
        />
      ) : (
        <SignInScreen notice={expired ? 'sessionExpired' : null} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1 },
});

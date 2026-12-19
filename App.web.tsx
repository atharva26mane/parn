// Web build only: draws Parn's screens with made-up data so scripts/screens.mjs can take screenshots of
// each screen in each theme, light and dark. Parn itself is Android only; the phone build uses App.tsx.
// Open with ?theme=forest|volcano|himalaya&mode=light|dark&screen=app|signin|onboarding|lock|gallery.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';

import './src/i18n';
import { PreferencesProvider } from './src/theme';
import { AppTabs } from './src/navigation/AppTabs';
import { SignInScreen } from './src/screens/SignInScreen';
import { OnboardingScreen } from './src/screens/onboarding/OnboardingScreen';
import { LockScreen } from './src/lock/LockScreen';
import { GalleryScreen } from './src/screens/GalleryScreen';
import { SHOT_USER, seed } from './src/shots/seed';

const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const screen = params.get('screen') ?? 'app';
const theme = params.get('theme') ?? 'forest';
const mode = params.get('mode') === 'dark' ? 'dark' : 'light';

export default function ShotsApp() {
  const [ready, setReady] = useState(false);
  const [fontsLoaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  useEffect(() => {
    void seed({ theme, mode, onboarded: screen === 'app' || screen === 'lock', meal: params.get('meal') === '1', bottle: params.get('bottle') === '1', catchup: params.get('catchup') === '1', urine: params.get('urine') === '1', home: params.get('home') === '1', history: params.get('history') === '1', nosleep: params.get('nosleep') === '1', rem: params.get('rem') === '1', track: params.get('track') === '1', backup: params.get('backup') === '1', ck: params.get('ck') ?? '' }).then(() => setReady(true), (e) => { console.error('seed failed', e); setReady(true); });
  }, []);
  if (!ready || !fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <View style={{ flex: 1 }} testID="shots-ready">
          <PreferencesProvider userId={SHOT_USER} fontsLoaded={fontsLoaded}>
            {screen === 'signin' ? <SignInScreen notice={null} />
              : screen === 'onboarding' ? <OnboardingScreen userId={SHOT_USER} googleName="Asha" initialStep={Number(params.get('step') ?? 0)} onDone={() => undefined} />
              : screen === 'gallery' ? <GalleryScreen visible onClose={() => undefined} />
              : screen === 'lock' ? <LockScreen mode="unlock" userId={SHOT_USER} onDone={() => undefined} onCancel={() => undefined} onForgot={async () => false} />
              : <AppTabs name="Asha" email="asha@example.com" userId={SHOT_USER} restoreFailed={false} recoveryWaiting={false} recoveryNotice={false} onBeforeSignOut={() => undefined} />}
          </PreferencesProvider>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

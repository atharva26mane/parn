// Sign-in, in Parn's kit (Daily Log Next features/auth/AuthGate "signin" state): the theme's background, the app's name
// in the big heavy type (auth-brand), the tagline, "Pick the Google account you want to use on the next screen.", the Continue with Google
// button with Google's mark, and two short points (your logs stay yours; a tracker, not medical advice). The approval
// line is left out: Parn has no admin approval. OpeningScreen is the gate's "Opening your log" state: the same name, a
// spinner and the line. Both stack from the top, 16 apart, as auth-inner does.
// Before sign-in there are no saved preferences yet, so it uses the Forest theme and follows the phone's light or dark mode.
import { useContext, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Alert, Button, KitText } from '../components/kit';
import type { IconProps } from '../components/kit/icons';
import { signInWithGoogle, type SignInErrorKey } from '../lib/auth';
import { buildTheme, ThemeContext, ThemeProvider, useTheme } from '../theme/core';
import { size } from '../theme/tokens';

type Props = { notice?: 'sessionExpired' | null; fontsLoaded?: boolean };


/** Uses the app's theme when there is one; otherwise Forest in the phone's light or dark mode. */
function Themed({ fontsLoaded, children }: { fontsLoaded?: boolean; children: ReactNode }) {
  const outer = useContext(ThemeContext);
  const scheme = useColorScheme();
  const { i18n } = useTranslation();
  if (outer) return <>{children}</>;
  const theme = buildTheme({ name: 'forest', dark: scheme === 'dark', language: i18n.language, fontsLoaded: fontsLoaded ?? true });
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

export function SignInScreen(props: Props) {
  return <Themed fontsLoaded={props.fontsLoaded}><SignInBody notice={props.notice} /></Themed>;
}

/** While the app opens the database and checks the session: a spinner and "Opening your log". */
export function OpeningScreen({ fontsLoaded }: { fontsLoaded?: boolean }) {
  return <Themed fontsLoaded={fontsLoaded}><OpeningBody /></Themed>;
}

/** Daily Log Next's auth-brand: the app's name in hero type (56, heavy, tight). */
function Brand() {
  const { t } = useTranslation();
  return <KitText size="hero" role="display" header>{t('app.name')}</KitText>;
}

function OpeningBody() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: colors.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} testID="opening">
      <Brand />
      <View style={styles.stack} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.accent} size="large" style={styles.spin} />
        <KitText tone="text2">{t('signIn.opening')}</KitText>
      </View>
    </View>
  );
}

// Google's own four-colour "G" (brand colours, as in Daily Log Next design/icons IconGoogle). The colour prop is ignored.
const G_PATHS: [string, string][] = [
  ['#4285F4', 'M23 12.27c0-.8-.07-1.56-.2-2.3H12v4.35h6.17a5.3 5.3 0 0 1-2.3 3.47v2.88h3.7C21.8 18.7 23 15.7 23 12.27z'],
  ['#34A853', 'M12 23.5c3.1 0 5.7-1.03 7.6-2.8l-3.7-2.88c-1.03.7-2.35 1.1-3.9 1.1-3 0-5.5-2.02-6.4-4.75H1.8v2.97A11.5 11.5 0 0 0 12 23.5z'],
  ['#FBBC05', 'M5.6 14.17a6.9 6.9 0 0 1 0-4.34V6.86H1.8a11.5 11.5 0 0 0 0 10.28l3.8-2.97z'],
  ['#EA4335', 'M12 5.08c1.7 0 3.2.58 4.4 1.72l3.3-3.3A11.4 11.4 0 0 0 12 .5C7.5.5 3.7 3.1 1.8 6.86l3.8 2.97C6.5 7.1 9 5.08 12 5.08z'],
];
export function GoogleMark({ size: s = size.iconMd }: IconProps) {
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="google-mark">
      {G_PATHS.map(([fill, d]) => <Path key={fill} fill={fill} d={d} />)}
    </Svg>
  );
}

function SignInBody({ notice }: { notice?: 'sessionExpired' | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInErrorKey | null>(null);
  const onSignIn = async () => {
    setBusy(true);
    setError(null);
    const res = await signInWithGoogle();
    if (!res.ok) setError(res.error);
    setBusy(false);
  };
  const message = error ? t(`signIn.${error}`) : notice ? t(`signIn.${notice}`) : null;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} testID="sign-in">
      <Brand />
      <View style={styles.stack}>
        <KitText tone="text2">{t('app.tagline')}</KitText>
        <KitText size="label" tone="text3">{t('signIn.pick')}</KitText>
        {message ? <Alert tone={error ? 'bad' : 'warn'} title={message} testID="sign-in-message" /> : null}
        <Button full label={t('signIn.button')} icon={GoogleMark} onPress={() => void onSignIn()} loading={busy} disabled={busy} testID="sign-in-button" />
        <View style={styles.points} testID="sign-in-points">
          {(['pointPrivate', 'pointMedical'] as const).map((k) => (
            <View key={k} style={[styles.point, { borderLeftColor: colors.accentSoft }]}>
              <KitText size="label" tone="text2">{t(`signIn.${k}`)}</KitText>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

// Daily Log Next's auth.css: padding 24 / 16, parts 16 apart, the points 8 below the button and 12 apart.
const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, gap: 16 },
  stack: { gap: 16 },
  spin: { alignSelf: 'flex-start' },
  points: { gap: 12, marginTop: 8 },
  point: { borderLeftWidth: 4, paddingLeft: 16 },
});

// Sign-in, in Parn's kit: the theme's background, the app mark, a heading, the tagline and one main button.
// Before sign-in there are no saved preferences yet, so it uses the Forest theme and follows the phone's light or dark mode.
import { useContext, useState } from 'react';
import { ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Icons, KitText } from '../components/kit';
import { signInWithGoogle, type SignInErrorKey } from '../lib/auth';
import { buildTheme, ThemeContext, ThemeProvider, useTheme } from '../theme/core';
import { size } from '../theme/tokens';

type Props = { notice?: 'sessionExpired' | null; fontsLoaded?: boolean };

const MARK = 72;

export function SignInScreen(props: Props) {
  const outer = useContext(ThemeContext);
  const scheme = useColorScheme();
  const { i18n } = useTranslation();
  if (outer) return <SignInBody notice={props.notice} />;
  const theme = buildTheme({ name: 'forest', dark: scheme === 'dark', language: i18n.language, fontsLoaded: props.fontsLoaded ?? true });
  return <ThemeProvider theme={theme}><SignInBody notice={props.notice} /></ThemeProvider>;
}

function SignInBody({ notice }: { notice?: 'sessionExpired' | null }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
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
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container} testID="sign-in">
      <View style={styles.top}>
        <View style={[styles.mark, { backgroundColor: colors.accentSoft, borderRadius: radius.pill }]}>
          <Icons.Drop size={size.iconLg} color={colors.accent} weight="fill" />
        </View>
        <KitText size="heading" role="display" header>{t('signIn.title')}</KitText>
        <KitText size="body" tone="text2">{t('app.tagline')}</KitText>
      </View>
      <View style={styles.bottom}>
        {message ? <Alert tone={error ? 'bad' : 'warn'} title={message} testID="sign-in-message" /> : null}
        <Button full label={t('signIn.button')} onPress={() => void onSignIn()} loading={busy} disabled={busy} testID="sign-in-button" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'space-between', padding: 24, paddingTop: 96, paddingBottom: 48, gap: 32 },
  top: { gap: 12 },
  mark: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  bottom: { gap: 16 },
});

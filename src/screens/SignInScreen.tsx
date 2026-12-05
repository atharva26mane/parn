import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signInWithGoogle, type SignInErrorKey } from '../lib/auth';
import { lightPalette as c } from '../theme/palettes';

type Props = { notice?: 'sessionExpired' | null };

// Shown before sign-in, outside the theme provider, so it uses the light palette directly.
/** Blue welcome panel, three short promises, ONE "Continue with Google" button, small terms line. */
export function SignInScreen({ notice }: Props) {
  const { t } = useTranslation();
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
    <ScrollView contentContainerStyle={[styles.root, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.hero, { paddingTop: insets.top + 56 }]}>
        <Text accessibilityRole="header" style={styles.title}>{t('signIn.title')}</Text>
        <Text style={styles.tagline}>{t('app.tagline')}</Text>
      </View>
      <View style={styles.body}>
        {(['intro1', 'intro2', 'intro3'] as const).map((k) => (
          <View key={k} style={styles.point}>
            <Text style={styles.mark}>✓</Text>
            <Text style={styles.pointText}>{t(`signIn.${k}`)}</Text>
          </View>
        ))}
        {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}
        <Pressable onPress={() => void onSignIn()} disabled={busy} accessibilityRole="button" accessibilityLabel={t('signIn.button')} accessibilityState={{ busy }} style={styles.primary}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={styles.primaryText}>{t('signIn.button')}</Text>}
        </Pressable>
        <Text style={styles.terms}>{t('signIn.terms')}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, backgroundColor: c.background },
  hero: { backgroundColor: c.primary, paddingHorizontal: 24, paddingBottom: 40, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: 8 },
  title: { color: c.onPrimary, fontSize: 30, fontWeight: '700' },
  tagline: { color: c.onPrimary, fontSize: 17, opacity: 0.9 },
  body: { flex: 1, padding: 24, gap: 16, justifyContent: 'flex-end' },
  point: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  mark: { color: c.primary, fontSize: 18, fontWeight: '700' },
  pointText: { color: c.text, fontSize: 17, flex: 1 },
  primary: { minHeight: 52, borderRadius: 26, backgroundColor: c.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  primaryText: { color: c.background, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  terms: { color: c.muted, fontSize: 13, textAlign: 'center' },
  error: { color: c.error, fontSize: 15 },
});

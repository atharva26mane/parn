import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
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
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const { width } = useWindowDimensions();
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
        <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))} style={{ marginHorizontal: -24 }}>
          {[1, 2, 3].map((n) => (
            <View key={n} accessible accessibilityLabel={`${t('signIn.intro.slide', { n })}. ${t(`signIn.intro.t${n}`)}. ${t(`signIn.intro.d${n}`)}`} style={[styles.slide, { width }]}>
              <Text style={styles.slideTitle}>{t(`signIn.intro.t${n}`)}</Text>
              <Text style={styles.slideText}>{t(`signIn.intro.d${n}`)}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[0, 1, 2].map((i) => <View key={i} style={[styles.dot, { width: i === page ? 22 : 8, backgroundColor: i === page ? c.primary : c.border }]} />)}
        </View>
        {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}
        {page < 2 ? (
          <Pressable onPress={() => { const next = page + 1; setPage(next); pager.current?.scrollTo({ x: next * width, animated: true }); }} accessibilityRole="button" accessibilityLabel={t('signIn.intro.next')} style={styles.primary}>
            <Text style={styles.primaryText}>{t('signIn.intro.next')}</Text>
          </Pressable>
        ) : (
        <Pressable onPress={() => void onSignIn()} disabled={busy} accessibilityRole="button" accessibilityLabel={t('signIn.button')} accessibilityState={{ busy }} style={styles.primary}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={styles.primaryText}>{t('signIn.button')}</Text>}
        </Pressable>
        )}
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
  slide: { paddingHorizontal: 24, gap: 8, justifyContent: 'center', minHeight: 160 },
  slideTitle: { color: c.text, fontSize: 24, fontWeight: '700' },
  slideText: { color: c.muted, fontSize: 17 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { height: 8, borderRadius: 4 },
  primary: { minHeight: 52, borderRadius: 26, backgroundColor: c.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  primaryText: { color: c.background, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  terms: { color: c.muted, fontSize: 13, textAlign: 'center' },
  error: { color: c.error, fontSize: 15 },
});

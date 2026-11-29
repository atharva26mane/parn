import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LANGUAGES } from '../i18n';
import { signInWithGoogle, type SignInErrorKey } from '../lib/auth';

type Props = { notice?: 'sessionExpired' | null };

export function SignInScreen({ notice }: Props) {
  const { t, i18n } = useTranslation();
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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        {t('signIn.title')}
      </Text>
      <Text style={styles.tagline}>{t('app.tagline')}</Text>

      <Text style={styles.label}>{t('signIn.language')}</Text>
      <View style={styles.langRow}>
        {LANGUAGES.map((l) => {
          const selected = i18n.language === l.code;
          return (
            <Pressable
              key={l.code}
              onPress={() => void i18n.changeLanguage(l.code)}
              accessibilityRole="button"
              accessibilityLabel={l.label}
              accessibilityState={{ selected }}
              style={[styles.langBtn, selected && styles.langBtnSelected]}
            >
              <Text style={[styles.langText, selected && styles.langTextSelected]}>
                {selected ? '✓ ' : ''}
                {l.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => void onSignIn()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={t('signIn.button')}
        style={styles.primary}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('signIn.button')}</Text>}
      </Pressable>

      {message ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
  title: { fontSize: 26, fontWeight: '700' },
  tagline: { fontSize: 16, opacity: 0.8 },
  label: { fontSize: 14, marginTop: 16 },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1A73E8',
  },
  langBtnSelected: { backgroundColor: '#1A73E8' },
  langText: { fontSize: 16, color: '#1A73E8' },
  langTextSelected: { color: '#fff', fontWeight: '700' },
  primary: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: '#1A73E8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginTop: 8,
  },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  error: { color: '#B00020', fontSize: 15 },
});

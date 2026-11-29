import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { addTestItem, countTestItems } from '../db';
import { signOut } from '../lib/auth';

type Props = { name: string; onBeforeSignOut: () => void };

export function HomeScreen({ name, onBeforeSignOut }: Props) {
  const { t } = useTranslation();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => setCount(await countTestItems()), []);

  useEffect(() => {
    let active = true;
    void countTestItems().then((c) => {
      if (active) setCount(c);
    });
    return () => {
      active = false;
    };
  }, []);

  const onAdd = async () => {
    await addTestItem('test');
    await refresh();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.hello} accessibilityRole="header">
        {t('home.hello', { name })}
      </Text>
      <Text style={styles.body}>{t('home.savedItems', { count })}</Text>
      <Pressable
        onPress={() => void onAdd()}
        accessibilityRole="button"
        accessibilityLabel={t('home.addTestItem')}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{t('home.addTestItem')}</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          onBeforeSignOut();
          void signOut();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('home.signOut')}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{t('home.signOut')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
  hello: { fontSize: 26, fontWeight: '700' },
  body: { fontSize: 16 },
  primary: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: '#1A73E8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  secondary: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1A73E8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  secondaryText: { color: '#1A73E8', fontSize: 16, textAlign: 'center' },
});

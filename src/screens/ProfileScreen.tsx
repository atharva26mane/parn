import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { SettingsScreen } from './SettingsScreen';

type Props = { userId: string; name: string; photoUrl: string | null; onBeforeSignOut: () => void };

/** Name and Google photo on top, then every Settings section, unchanged. */
export function ProfileScreen({ userId, name, photoUrl, onBeforeSignOut }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [photoFailed, setPhotoFailed] = useState(false);
  const initial = [...name.trim()][0]?.toUpperCase() ?? '?';
  const header = (
    <View style={styles.header}>
      {photoUrl && !photoFailed ? (
        <Image source={{ uri: photoUrl }} onError={() => setPhotoFailed(true)} accessibilityLabel={t('profile.photoLabel')} style={[styles.photo, { borderColor: theme.colors.border }]} />
      ) : (
        <View accessible accessibilityLabel={t('profile.photoLabel')} style={[styles.photo, styles.initial, { backgroundColor: theme.colors.primary }]}>
          <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('heading'), fontWeight: '700' }}>{initial}</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading') }}>{name || t('profile.title')}</Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('profile.title')}</Text>
      </View>
    </View>
  );
  return <SettingsScreen userId={userId} name={name} onBeforeSignOut={onBeforeSignOut} header={header} />;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  photo: { width: 72, height: 72, borderRadius: 36, borderWidth: 1 },
  initial: { alignItems: 'center', justifyContent: 'center' },
});

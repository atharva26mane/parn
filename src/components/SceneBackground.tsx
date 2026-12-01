import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { timeOfDay } from '../theme/scene';
import { useTheme } from '../theme';

// One scene for now. Compressed WebP, under 400 KB.
const SCENE = require('../../assets/scene-home.webp');

/** The picture behind Home, with a soft wash that changes with the time of day. Static, so it costs no battery. */
export function SceneBackground({ now, children }: { now: Date; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Image source={SCENE} resizeMode="cover" accessible={false} importantForAccessibility="no" style={styles.fill} />
      <View pointerEvents="none" style={[styles.fill, { backgroundColor: theme.scene.overlay[timeOfDay(now)] }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, width: '100%', height: '100%' },
});

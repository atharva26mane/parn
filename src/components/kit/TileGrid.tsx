import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import type { Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type Tile = { key: string; label: string; icon: Icon; hint?: string; onPress: () => void };

/** Quick tiles (for example in the + sheet): an icon over a short label, three or four to a row. */
export function TileGrid({ tiles, columns = 3 }: { tiles: Tile[]; columns?: 3 | 4 }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.grid}>
      {tiles.map((tile) => (
        <View key={tile.key} style={{ width: `${100 / columns}%`, padding: 4 }}>
          <Tappable testID={`tile-${tile.key}`} label={tile.label} hint={tile.hint} onPress={tile.onPress} style={[styles.tile, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
            <tile.icon size={28} color={colors.accent} weight="duotone" />
            <KitText size="caption" role="bodySemi" align="center">{tile.label}</KitText>
          </Tappable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  tile: { minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
});

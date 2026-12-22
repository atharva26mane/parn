import { StyleSheet, View } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import { size } from '../../theme/tokens';
import type { Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type Tile = { key: string; label: string; icon: Icon; color?: keyof Palette; sub?: string; hint?: string; onPress: () => void };

/** Daily Log's .ds-tiles: four (or three) to a row, each an icon in a rounded box over a short label. */
export function TileGrid({ tiles, columns = 4 }: { tiles: Tile[]; columns?: 3 | 4 }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  return (
    <View style={styles.grid}>
      {tiles.map((tile) => (
        <View key={tile.key} style={[styles.cell, { width: `${100 / columns}%` }]}>
          <Tappable testID={`tile-${tile.key}`} label={tile.sub ? `${tile.label}, ${tile.sub}` : tile.label} hint={tile.hint} onPress={tile.onPress} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.tile, { backgroundColor: colors.surface, borderRadius: radius.tile }, theme.shadow(1)]}>
            <View style={[styles.icon, { backgroundColor: colors.surface2, borderRadius: radius.sm }]}>
              <tile.icon size={size.iconMd} color={colors[tile.color ?? 'accent']} />
            </View>
            <KitText size="caption" role="bodySemi" align="center">{tile.label}</KitText>
            {tile.sub ? <KitText size="caption" role="bodyMedium" tone="text3" align="center">{tile.sub}</KitText> : null}
          </Tappable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  cell: { padding: 4 },
  // flexGrow: tiles in one row are as tall as the tallest (DLN grid rows), so a tile with a second line does not stand out.
  tile: { flexGrow: 1, minHeight: size.tileMin, alignItems: 'center', justifyContent: 'flex-start', gap: 8, paddingVertical: 12, paddingHorizontal: 4 },
  icon: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
});

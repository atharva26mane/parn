import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '../icons';
import { BottomSheet } from './ui/BottomSheet';
import { useTheme } from '../theme';

export type PlusTile = 'water' | 'food' | 'body' | 'activity' | 'todo' | 'reminder';
const TILES: { id: PlusTile; icon: IconName }[] = [
  { id: 'water', icon: 'water' }, { id: 'food', icon: 'food' }, { id: 'body', icon: 'body' },
  { id: 'activity', icon: 'activity' }, { id: 'todo', icon: 'todo' }, { id: 'reminder', icon: 'reminder' },
];

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Tiles whose sheet exists. Others show "Coming soon" and do nothing. */
  available: readonly PlusTile[];
  onPick: (tile: PlusTile) => void;
};

/** The + menu: a bottom sheet with 2 rows of 3 big tiles. */
export function PlusMenu({ visible, onClose, available, onPick }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={t('add.menu.menuLabel')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 16 }}>{t('add.menu.title')}</Text>
      <View style={[styles.grid, { backgroundColor: colors.background }]}>
        {TILES.map(({ id, icon }) => {
          const ready = available.includes(id);
          const name = t(`add.menu.${id}`);
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={ready ? t('add.menu.tileLabel', { name }) : t('add.menu.tileSoonLabel', { name })}
              accessibilityState={{ disabled: !ready }}
              disabled={!ready}
              onPress={() => onPick(id)}
              style={[styles.tile, { opacity: ready ? 1 : 0.5 }]}
            >
              <View style={[styles.circle, { backgroundColor: colors.surface, borderColor: colors.border }]}><Icon name={icon} size={30} color={colors.text} /></View>
              <Text style={{ color: colors.text, fontSize: font('body'), fontWeight: '600', textAlign: 'center' }}>{name}</Text>
              {ready ? null : <Text style={{ color: colors.muted, fontSize: font('caption'), textAlign: 'center' }}>{t('add.menu.soon')}</Text>}
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 20, padding: 16, borderRadius: 28 }, tile: { width: '33.33%', minHeight: 104, alignItems: 'center', gap: 8 }, circle: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 2 } });

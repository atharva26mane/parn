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
  const { colors, radius, font } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={t('add.menu.menuLabel')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 16 }}>{t('add.menu.title')}</Text>
      <View style={styles.grid}>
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
              style={[styles.tile, { backgroundColor: colors.primarySoft, borderRadius: radius.lg, opacity: ready ? 1 : 0.55 }]}
            >
              <Icon name={icon} size={32} color={colors.primaryDark} />
              <Text style={{ color: colors.text, fontSize: font('body'), fontWeight: '600', textAlign: 'center' }}>{name}</Text>
              {ready ? null : <Text style={{ color: colors.muted, fontSize: font('caption'), textAlign: 'center' }}>{t('add.menu.soon')}</Text>}
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, tile: { width: '31%', flexGrow: 1, minHeight: 104, minWidth: 96, padding: 12, alignItems: 'center', justifyContent: 'center', gap: 6 } });

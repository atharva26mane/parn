// Customise Home (Daily Log Next features/today/HomeLayout CustomiseHome): show, hide and move each Home card.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, IconButton, KitText, Switch } from '../components/kit';
import { useTheme } from '../theme';
import { isDefaultLayout, homeLayout, moveCard, showCard, type HomeLayout } from './layout';

export function CustomiseHome({ visible, onClose, layout, onChange }: { visible: boolean; onClose: () => void; layout: HomeLayout; onChange: (l: HomeLayout) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('home.custom.title')} testID="home-custom-sheet">
      <View style={styles.list}>
        <KitText size="label" tone="text2">{t('home.custom.hint')}</KitText>
        {layout.order.map((id, i) => {
          const name = t(`home.custom.cards.${id}`);
          return (
            <View key={id} style={[styles.row, { borderColor: colors.line, borderRadius: radius.card }]} testID={`home-custom-${id}`}>
              <View style={styles.grow}>
                <KitText role="bodySemi">{name}</KitText>
                <KitText size="caption" tone="text3">{t(`home.custom.subs.${id}`)}</KitText>
              </View>
              <IconButton variant="plain" icon={Icons.ArrowUp} label={t('home.custom.up', { name })} disabled={i === 0} onPress={() => onChange(moveCard(layout, id, -1))} testID={`home-custom-up-${id}`} />
              <IconButton variant="plain" icon={Icons.ArrowDown} label={t('home.custom.down', { name })} disabled={i === layout.order.length - 1} onPress={() => onChange(moveCard(layout, id, 1))} testID={`home-custom-down-${id}`} />
              <Switch label={t('home.custom.show', { name })} value={!layout.hidden.includes(id)} onChange={(on) => onChange(showCard(layout, id, on))} testID={`home-custom-show-${id}`} />
            </View>
          );
        })}
        <View style={styles.start}>
          <Button small variant="ghost" icon={Icons.Undo} label={t('home.custom.reset')} disabled={isDefaultLayout(layout)} onPress={() => onChange(homeLayout(null))} testID="home-custom-reset" />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  grow: { flex: 1, gap: 2 },
  start: { alignItems: 'flex-start' },
});

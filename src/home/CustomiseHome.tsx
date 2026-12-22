// Customise Home (Daily Log Next features/today/HomeLayout CustomiseHome): show, hide and move each Home card.
// Plain rows with thin lines between them, and Reset centred at the end, as in DLN home.css (#hx-custom-sheet).
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, IconButton, KitText, Switch } from '../components/kit';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { isDefaultLayout, homeLayout, moveCard, showCard, type HomeLayout } from './layout';

export function CustomiseHome({ visible, onClose, layout, onChange }: { visible: boolean; onClose: () => void; layout: HomeLayout; onChange: (l: HomeLayout) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('home.custom.title')} testID="home-custom-sheet">
      <KitText size="label" tone="text2" style={styles.hint}>{t('home.custom.hint')}</KitText>
      <View>
        {layout.order.map((id, i) => {
          const name = t(`home.custom.cards.${id}`);
          return (
            <View key={id}>
              <View style={[styles.row, i ? { borderTopWidth: size.line, borderTopColor: colors.line } : null]} testID={`home-custom-${id}`}>
                <View style={styles.grow}>
                  <KitText role="bodySemi">{name}</KitText>
                  <KitText size="caption" tone="text2">{t(`home.custom.subs.${id}`)}</KitText>
                </View>
                <IconButton variant="plain" icon={Icons.ArrowUp} label={t('home.custom.up', { name })} disabled={i === 0} onPress={() => onChange(moveCard(layout, id, -1))} testID={`home-custom-up-${id}`} />
                <IconButton variant="plain" icon={Icons.ArrowDown} label={t('home.custom.down', { name })} disabled={i === layout.order.length - 1} onPress={() => onChange(moveCard(layout, id, 1))} testID={`home-custom-down-${id}`} />
                <View style={styles.sw}>
                  <Switch label={t('home.custom.show', { name })} value={!layout.hidden.includes(id)} onChange={(on) => onChange(showCard(layout, id, on))} testID={`home-custom-show-${id}`} />
                </View>
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.foot}>
        <Button small variant="ghost" icon={Icons.Undo} label={t('home.custom.reset')} disabled={isDefaultLayout(layout)} onPress={() => onChange(homeLayout(null))} testID="home-custom-reset" />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8 },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  sw: { marginLeft: 8 },
  foot: { alignItems: 'center', paddingTop: 12 },
});

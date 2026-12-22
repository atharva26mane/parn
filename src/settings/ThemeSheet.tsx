// The Theme sheet, as in Daily Log Next (features/settings/sheets.tsx ThemeSheet): one row per theme with a dot in that
// theme's own colour, its name and one line about it, and a tick on the picked one. Picking a theme saves it, closes the
// sheet and takes the page back to the top. Parn also keeps its light, dark or follow-the-phone choice, smaller, under it.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Glyph, KitText, SegmentedControl, Tappable } from '../components/kit';
import { makePalette, THEME_NAMES, useTheme, type ThemeMode, type ThemeName } from '../theme';
import { size } from '../theme/tokens';

const MODES: ThemeMode[] = ['light', 'dark', 'system'];
/** Daily Log Next's row: 64 tall, padding 12/16, and a 3 px ring on the picked one (3 less padding, so it does not move). */
const ROW_MIN = 64;
const RING = 3;
const DOT = 44;

type Props = { visible: boolean; themeName: ThemeName; mode: ThemeMode; onPick: (name: ThemeName) => void; onMode: (mode: ThemeMode) => void; onClose: () => void };

export function ThemeSheet({ visible, themeName, mode, onPick, onMode, onClose }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('settings.theme')} testID="theme-sheet">
      <View style={styles.body}>
        <View style={styles.stack} accessibilityRole="radiogroup" accessibilityLabel={t('settings.palette')}>
          {THEME_NAMES.map((name) => {
            const on = name === themeName;
            const dot = makePalette(name, theme.dark).accent;
            return (
              <Tappable
                key={name}
                role="radio"
                state={{ checked: on }}
                label={t(`settings.paletteValues.${name}`)}
                hint={t(`settingsPage.themeSub.${name}`)}
                hapticKind="success"
                onPress={() => onPick(name)}
                pressedStyle={{ backgroundColor: colors.surface2 }}
                style={[styles.row, { backgroundColor: colors.surface, borderRadius: radius.card }, on ? { borderWidth: RING, borderColor: colors.accent, paddingVertical: 12 - RING, paddingHorizontal: 16 - RING } : theme.shadow(1)]}
                testID={`theme-${name}`}
              >
                <View style={[styles.dot, { backgroundColor: dot, borderRadius: radius.pill }]} />
                <View style={styles.text}>
                  <KitText role="bodyBold">{t(`settings.paletteValues.${name}`)}</KitText>
                  <KitText size="caption" tone="text3">{t(`settingsPage.themeSub.${name}`)}</KitText>
                </View>
                <View style={styles.pick}>{on ? <Glyph name="check-circle" weight="fill" size={size.iconMd} color={colors.accent} /> : null}</View>
              </Tappable>
            );
          })}
        </View>
        <View style={styles.mode}>
          <KitText size="label" role="bodyBold" tone="text2">{t('settings.themeMode')}</KitText>
          <SegmentedControl label={t('settings.themeMode')} value={mode} options={MODES.map((m) => ({ value: m, label: t(`settings.themeValues.${m}`) }))} onChange={onMode} testID="theme-mode" />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingBottom: 8 },
  stack: { gap: 12 },
  row: { minHeight: ROW_MIN, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  dot: { width: DOT, height: DOT },
  text: { flex: 1 },
  pick: { width: size.iconMd, alignItems: 'center' },
  mode: { gap: 8 },
});

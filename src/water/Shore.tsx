import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Card, KitText, Tappable } from '../components/kit';
import { useTheme } from '../theme/core';
import type { Shell } from './walk';

const SHELL_W = 38;
const SHELL_H = 40;
const BODY = 'M20 36 C8 33 3 22 7 13 C10 7 16 4 20 4 C24 4 30 7 33 13 C37 22 32 33 20 36Z';
const RIB = 'M20 36 L20 7 M20 36 L11 10 M20 36 L29 10 M20 36 L6 19 M20 36 L34 19';
const BASE = 'M15 36 h10 l-2 4 h-6z';
/** A shell with nothing logged that day is faded, like Daily Log Next. */
const EMPTY_OPACITY = 0.45;

/**
 * Daily Log Next's "Your week on the shore": the last 7 days as shells, filled when that day reached the water
 * target. Tap a shell to open that day in History.
 */
export function Shore({ list, onOpenDay }: { list: readonly Shell[]; onOpenDay: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius, name: themeName } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const dayName = (wd: number) => new Date(2024, 0, 7 + wd).toLocaleDateString(i18n.language, { weekday: 'short' });
  return (
    <Card title={t(themeName === 'forest' ? 'waterScreen.shore.titleForest' : 'waterScreen.shore.title')} testID="water-shore">
      <KitText size="caption" tone="text2">{t(`waterScreen.shore.sub.${themeName}`)}</KitText>
      <View style={styles.shells}>
        {list.map((s) => {
          const day = dayName(s.weekday);
          const note = s.empty ? t('waterScreen.shore.nothing') : s.met ? t('waterScreen.shore.met', { ml: fmt(s.ml) }) : t('waterScreen.shore.ml', { ml: fmt(s.ml) });
          return (
            <Tappable key={s.key} label={`${day}, ${note}`} hint={t('waterScreen.shore.hint')} onPress={() => onOpenDay(s.key)} style={styles.shell} testID={`water-shell-${s.key}`}>
              <View style={s.empty ? { opacity: EMPTY_OPACITY } : null}>
                <Svg width={SHELL_W} height={SHELL_H} viewBox="0 0 40 42">
                  <Path d={BODY} fill={s.met ? colors.water : colors.surface2} stroke={s.met ? colors.water : colors.text3} strokeWidth={1} />
                  <Path d={RIB} stroke={s.met ? colors.surface : colors.text3} strokeWidth={1} />
                  <Path d={BASE} fill={s.met ? colors.water : colors.surface2} stroke={s.met ? colors.water : colors.text3} strokeWidth={1} />
                </Svg>
              </View>
              <View style={[styles.day, s.today ? { backgroundColor: colors.accent, borderRadius: radius.pill } : null]}>
                <KitText size="caption" role="bodySemi" tone={s.today ? 'onAccent' : 'text2'}>{day}</KitText>
              </View>
              <KitText size="caption" tone="text2" tabular>{s.empty ? '-' : fmt(s.ml)}</KitText>
            </Tappable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  shells: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  shell: { flex: 1, alignItems: 'center', gap: 4, minHeight: 44, minWidth: 44, paddingVertical: 4 },
  day: { paddingHorizontal: 8 },
});

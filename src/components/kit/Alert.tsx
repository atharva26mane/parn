import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { CheckCircle, Drop, Info, Warning, X, type Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type AlertTone = 'accent' | 'good' | 'warn' | 'bad' | 'water';

/** Daily Log's .ds-alert: a soft coloured box with an icon, a title, a line, optional buttons and an optional close. */
export function Alert({ tone = 'accent', title, text, icon, actions, onClose, closeLabel, testID }: { tone?: AlertTone; title: string; text?: string; icon?: Icon; actions?: ReactNode; onClose?: () => void; /** The x's label (DLN dismissLabel), "Close" when not given. */ closeLabel?: string; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const look = {
    accent: { c: colors.accent, bg: colors.accentSoft, icon: Info },
    good: { c: colors.good, bg: colors.goodSoft, icon: CheckCircle },
    warn: { c: colors.warn, bg: colors.warnSoft, icon: Warning },
    bad: { c: colors.bad, bg: colors.badSoft, icon: Warning },
    water: { c: colors.water, bg: colors.waterSoft, icon: Drop },
  }[tone];
  const IconC = icon ?? look.icon;
  return (
    <View testID={testID} accessibilityRole={tone === 'bad' ? 'alert' : 'summary'} accessibilityLiveRegion="polite" style={[styles.box, { backgroundColor: look.bg, borderRadius: radius.card }]}>
      <IconC size={size.iconMd} color={look.c} weight="fill" />
      <View style={styles.body}>
        <KitText role="bodyBold">{title}</KitText>
        {text ? <KitText size="label" tone="text2">{text}</KitText> : null}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {onClose ? (
        <Tappable label={closeLabel ?? t('kit.close')} onPress={onClose} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.close, { borderRadius: radius.pill }]}>
          <X size={size.iconSm} color={colors.text2} />
        </Tappable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16 },
  body: { flex: 1, gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  close: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center', marginTop: -12, marginRight: -12 },
});

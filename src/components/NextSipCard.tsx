import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { formatTime } from '../lib/water';
import type { Plan } from '../plan/engine';
import type { ReasonCode } from '../plan/reason';

type Props = {
  plan: Plan;
  reason: ReasonCode;
  onLog: (ml: number) => void;
};

/** Plain text states, so nothing depends on colour alone. Never states a medical or "safe" amount. */
export function NextSipCard({ plan, reason, onLog }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [showWhy, setShowWhy] = useState(false);
  const sip = plan.nextSip;
  const time = sip ? formatTime(sip.at) : '';

  let headline: string;
  let detail: string | null = null;
  let canLog = false;
  if (plan.state === 'invalid') headline = t('plan.invalid');
  else if (plan.state === 'goalReached') headline = t('plan.goalReached');
  else if (plan.state === 'afterCutoff') headline = t('plan.afterCutoff');
  else if (plan.state === 'nothingPlanned' || !sip) headline = t('plan.nothingPlanned');
  else if (plan.state === 'beforeWake') {
    headline = t('plan.firstSip', { time });
    detail = t('plan.firstSipMl', { ml: sip.ml });
    canLog = true;
  } else {
    headline = t('plan.next', { ml: sip.ml, time });
    canLog = true;
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]} accessibilityLabel={t('plan.cardTitle')}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700', flex: 1 }}>
          {headline}
        </Text>
        {canLog ? (
          <Pressable
            onPress={() => setShowWhy((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={t('plan.whyLabel')}
            accessibilityState={{ expanded: showWhy }}
            style={[styles.info, { minWidth: theme.touchTarget, minHeight: theme.touchTarget, borderColor: theme.colors.border }]}
          >
            <Text style={{ color: theme.colors.primary, fontSize: theme.font('caption'), fontWeight: '700' }}>{t('plan.why')}</Text>
          </Pressable>
        ) : null}
      </View>
      {detail ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{detail}</Text> : null}
      {showWhy ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('caption') }}>
          {t(`plan.reason.${reason}`)}
        </Text>
      ) : null}
      {canLog && sip ? (
        <Pressable
          onPress={() => onLog(sip.ml)}
          accessibilityRole="button"
          accessibilityLabel={t('plan.logThis') + `, ${sip.ml} ml`}
          style={[styles.button, { minHeight: theme.touchTarget, backgroundColor: theme.colors.primary, borderRadius: theme.radius.sm }]}
        >
          <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('plan.logThis')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  info: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});

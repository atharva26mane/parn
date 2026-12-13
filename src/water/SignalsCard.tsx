import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import type { BodySignal, Plan } from '../plan';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { signalEffects } from './timeline';
import type { UrineLevel } from '../logic/urine';
import { UrineScale } from './UrineScale';

/** Body signals, from Daily Log: how you feel in the last 3 hours changes the next sip. */
export function SignalsCard({ signals, plan, onTrack, onUrine }: { signals: BodySignal[]; plan: Plan | null; onTrack: () => void; onUrine: (level: UrineLevel) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const effects = signalEffects(signals);
  const ml = plan?.signalMl ?? 0;
  return (
    <Card title={t('waterScreen.signals.title')} testID="water-signals">
      <UrineScale onLog={onUrine} />
      {effects.length ? (
        <View style={styles.list}>
          {effects.map((e) => (
            <View key={e.code} style={styles.row}>
              <View style={[styles.dot, { borderRadius: radius.pill, backgroundColor: e.more ? colors.water : colors.good }]} />
              <KitText style={styles.grow}>{t(`waterScreen.signals.code.${e.code}`)}</KitText>
              <KitText size="caption" tone="text3" tabular>{formatTime(e.at)}</KitText>
            </View>
          ))}
          {ml ? <KitText size="label" tone="text2">{ml > 0 ? t('waterScreen.signals.bigger', { ml }) : t('waterScreen.signals.smaller', { ml: -ml })}</KitText> : null}
          {plan?.signalLimited ? <KitText size="label" tone="text2">{t('waterScreen.signals.limited')}</KitText> : null}
        </View>
      ) : (
        <KitText tone="text2">{t('waterScreen.signals.empty')}</KitText>
      )}
      <Button variant="secondary" icon={Icons.Heartbeat} label={t('waterScreen.signals.track')} onPress={onTrack} testID="water-track-signal" />
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  dot: { width: size.dot, height: size.dot },
  grow: { flex: 1 },
});

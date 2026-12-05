import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/Button';
import { HeroRing } from './ui/HeroRing';
import { useTheme } from '../theme';
import { formatTime } from '../lib/water';
import type { Plan } from '../plan';

type Props = { plan: Plan; totalMl: number; goalMl: number; now: Date; onDrank: (ml: number) => void; onAddOther: () => void; onOpenTimeline?: () => void };

/** The big water ring with the next sip in the middle, one "Drank it" button and a small link. */
export function HomeHero({ plan, totalMl, goalMl, now, onDrank, onAddOther, onOpenTimeline }: Props) {
  const { t } = useTranslation();
  const { colors, font, radius } = useTheme();
  const sip = plan.nextSip;
  const canLog = !!sip && (plan.state === 'active' || plan.state === 'beforeWake');
  const progress = goalMl > 0 ? totalMl / goalMl : 0;
  const mins = sip ? Math.max(0, Math.round((sip.at.getTime() - now.getTime()) / 60000)) : 0;
  const time = sip ? formatTime(sip.at) : '';

  let message: string | null = null;
  if (plan.state === 'invalid') message = t('plan.invalid');
  else if (plan.state === 'goalReached') message = t('plan.goalReached');
  else if (plan.state === 'afterCutoff') message = t('plan.afterCutoff');
  else if (!canLog) message = t('plan.nothingPlanned');

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surface, borderRadius: radius.sheet, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('water.timeline.openRing')} onPress={onOpenTimeline} disabled={!onOpenTimeline}>
      <HeroRing progress={progress} accessibilityLabel={t('home.ringLabel', { done: totalMl, goal: goalMl })}>
        <View style={styles.center}>
          {canLog && sip ? (
            <>
              <Text style={{ color: colors.text, fontSize: 44, fontWeight: '700' }}>{t('home.nextMl', { ml: sip.ml })}</Text>
              <Text style={{ color: colors.muted, fontSize: font('caption'), textAlign: 'center' }}>{mins > 0 ? t('home.nextAt', { time, mins }) : t('home.nextNow', { time })}</Text>
            </>
          ) : (
            <Text style={{ color: plan.state === 'goalReached' ? colors.success : colors.text, fontSize: font('body'), fontWeight: '600', textAlign: 'center' }}>{message}</Text>
          )}
        </View>
      </HeroRing>
      </Pressable>
      {canLog && sip ? (
        <View style={styles.actions}>
          <Button label={t('home.drankIt')} accessibilityLabel={t('home.drankItLabel', { ml: sip.ml })} onPress={() => onDrank(sip.ml)} style={styles.button} />
          <Button variant="text" label={t('home.addOther')} onPress={onAddOther} />
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { alignItems: 'center', gap: 20, borderWidth: 1, paddingVertical: 28, paddingHorizontal: 20 }, center: { alignItems: 'center', paddingHorizontal: 36, gap: 4 }, actions: { alignItems: 'center', gap: 4 }, button: { minWidth: 200 } });

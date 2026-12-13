import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Divider, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import type { Plan } from '../plan';
import type { ReasonCode } from '../plan/reason';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import type { PaceStatus, WaterTimeline } from './timeline';
import { inText, sipsText, urineWhy } from './words';

/** `bottleOpen`: the bottle sets the next sip, so this card shows no next sip of its own. */
type Props = { plan: Plan; reason: ReasonCode; timeline: WaterTimeline | null; now: Date; bottleOpen?: boolean; onLog: (ml: number) => void };

/** The day's plan, from Daily Log's plan card and timeline: the next sip with "Drank it", the strip, and the next three sips. */
export function PlanCard({ plan, reason, timeline, now, bottleOpen, onLog }: Props) {
  const { t, i18n } = useTranslation();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const sip = plan.nextSip;
  const due = !!timeline?.due;
  let title: string;
  let sub: string;
  if (plan.state === 'invalid') { title = t('plan.invalid'); sub = ''; }
  else if (plan.state === 'goalReached') { title = t('waterScreen.goalReached'); sub = t('waterScreen.thirstyOnly'); }
  else if (plan.state === 'afterCutoff' || plan.state === 'nothingPlanned' || !sip) {
    const left = Math.max(0, plan.goalMl - plan.consumedMl);
    title = t('waterScreen.over');
    sub = left ? t('waterScreen.overLeft', { ml: fmt(left) }) : t('waterScreen.sleepWell');
  } else if (plan.state === 'beforeWake') { title = t('plan.firstSip', { time: formatTime(sip.at) }); sub = `${fmt(sip.ml)} ${t('home.ml')}, ${sipsText(t, sip.ml)}`; }
  else if (due) { title = t('waterScreen.drinkNow', { ml: fmt(sip.ml) }); sub = t('waterScreen.dueAt', { sips: sipsText(t, sip.ml), time: formatTime(sip.at) }); }
  else { title = t('waterScreen.next', { ml: fmt(sip.ml), time: formatTime(sip.at) }); sub = `${sipsText(t, sip.ml)}, ${inText(t, sip.at.getTime() - now.getTime())}`; }
  let canLog = !!sip && (plan.state === 'active' || plan.state === 'beforeWake');
  if (bottleOpen && canLog) {
    title = t('waterScreen.bottleSets');
    sub = t('waterScreen.bottleSetsHelp');
    canLog = false;
  }

  return (
    <Card title={t('waterScreen.planTitle')} right={timeline ? <Pace status={timeline.status} /> : undefined} testID="water-plan">
      <View style={styles.next} accessibilityLiveRegion="polite">
        <KitText size="title" role="display">{title}</KitText>
        {sub ? <KitText tone="text2">{sub}</KitText> : null}
        {canLog && reason !== 'onSchedule' ? <KitText size="caption" tone="text3">{t(`plan.reason.${reason}`)}</KitText> : null}
        {canLog && !bottleOpen && plan.urine ? <KitText size="caption" tone="text3">{urineWhy(t, plan.urine)}</KitText> : null}
      </View>
      {canLog && sip ? <Button full variant={due ? 'primary' : 'secondary'} icon={Icons.Drop} label={t('waterScreen.drankIt')} hint={t('waterScreen.drankItHint', { ml: sip.ml })} onPress={() => onLog(sip.ml)} testID="water-drank" /> : null}
      {timeline ? (
        <>
          <Divider />
          <Strip timeline={timeline} />
          {timeline.comingUp.length ? (
            <View style={styles.list} accessibilityLabel={t(bottleOpen ? 'waterScreen.bottleSteps' : 'waterScreen.comingUp')} testID={bottleOpen ? 'water-bottle-steps' : 'water-coming-up'}>
              <KitText size="caption" role="bodyBold" tone="text2">{t(bottleOpen ? 'waterScreen.bottleSteps' : 'waterScreen.comingUp')}</KitText>
              {timeline.comingUp.map((s, i) => (
                <Row key={s.at.getTime()} time={formatTime(s.at)} ml={`${fmt(s.ml)} ${t('home.ml')}`} sub={sipsText(t, s.ml)} when={i === 0 ? (due ? t('waterScreen.now') : inText(t, s.at.getTime() - now.getTime())) : ''} first={i === 0} />
              ))}
            </View>
          ) : null}
          <KitText size="label" tone="text2">{t('waterScreen.drunkOf', { ml: fmt(plan.consumedMl), goal: fmt(plan.goalMl) })}</KitText>
        </>
      ) : null}
    </Card>
  );
}

function Pace({ status }: { status: PaceStatus }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (status === 'before') return null;
  const good = status === 'done' || status === 'ahead';
  const warn = status === 'behind';
  return (
    <View style={[styles.pace, { borderRadius: radius.pill, backgroundColor: good ? colors.goodSoft : warn ? colors.warnSoft : colors.surface2 }]}>
      <KitText size="caption" role="bodyBold" tone={good ? 'good' : warn ? 'warn' : 'text2'}>{t(`waterScreen.pace.${status}`)}</KitText>
    </View>
  );
}

function Strip({ timeline }: { timeline: WaterTimeline }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const left = (p: number) => `${(p * 100).toFixed(2)}%` as const;
  return (
    <View style={styles.strip}>
      <View accessible accessibilityLabel={t('waterScreen.stripLabel', { from: formatTime(timeline.start), to: formatTime(timeline.end), drunk: timeline.drunk.length, left: timeline.planned.length })} style={[styles.track, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
        {timeline.planned.map((p) => <View key={`p${p.at.getTime()}`} style={[styles.dot, styles.small, { left: left(p.pos), backgroundColor: colors.text3, borderRadius: radius.pill }]} />)}
        {timeline.drunk.map((p, i) => <View key={`d${p.at.getTime()}-${i}`} style={[styles.dot, { left: left(p.pos), backgroundColor: colors.water, borderRadius: radius.pill }]} />)}
        {timeline.next ? <View style={[styles.dot, styles.big, { left: left(timeline.next.pos), backgroundColor: colors.accent, borderColor: colors.surface, borderRadius: radius.pill }]} /> : null}
        {timeline.nowPos != null ? <View style={[styles.now, { left: left(timeline.nowPos), backgroundColor: colors.warn }]} /> : null}
      </View>
      <View style={styles.ends}>
        <KitText size="caption" tone="text3" tabular>{formatTime(timeline.start)}</KitText>
        <KitText size="caption" tone="text3" tabular>{formatTime(timeline.end)}</KitText>
      </View>
      <View style={styles.legend}>
        <Legend color={colors.water} label={t('waterScreen.legendDrunk')} />
        <Legend color={colors.accent} label={t('waterScreen.legendNext')} />
        <Legend color={colors.warn} label={t('waterScreen.legendNow')} bar />
      </View>
    </View>
  );
}

function Legend({ color, label, bar }: { color: string; label: string; bar?: boolean }) {
  const { radius } = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[bar ? styles.legendBar : styles.legendDot, { backgroundColor: color, borderRadius: radius.pill }]} />
      <KitText size="caption" tone="text2">{label}</KitText>
    </View>
  );
}

function Row({ time, ml, sub, when, first }: { time: string; ml: string; sub: string; when: string; first: boolean }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.row, { borderRadius: radius.md, backgroundColor: first ? colors.accentSoft : colors.surface2 }]}>
      <KitText role="bodyBold" tabular style={styles.time}>{time}</KitText>
      <View style={styles.grow}>
        <KitText role="bodySemi">{ml}</KitText>
        <KitText size="caption" tone="text2">{sub}</KitText>
      </View>
      {when ? <KitText size="caption" role="bodyBold" tone="text2">{when}</KitText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  next: { gap: 4 },
  list: { gap: 8 },
  pace: { paddingHorizontal: 12, paddingVertical: 4 },
  strip: { gap: 8 },
  track: { height: size.track + 12, justifyContent: 'center' },
  dot: { position: 'absolute', width: size.dot, height: size.dot, transform: [{ translateX: -size.dot / 2 }] },
  small: { width: 6, height: 6, transform: [{ translateX: -3 }], opacity: 0.6 },
  big: { width: 16, height: 16, transform: [{ translateX: -8 }], borderWidth: 3 },
  now: { position: 'absolute', width: 2, top: -4, bottom: -4, transform: [{ translateX: -1 }] },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8 },
  legendBar: { width: 3, height: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8 },
  time: { width: 56 },
  grow: { flex: 1 },
});

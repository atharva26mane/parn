import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import { bottleState, FINISH_CHOICES, type FinishChoice, type OpenBottle } from '../logic/bottle';
import { useTheme } from '../theme/core';
import { size as tokens } from '../theme/tokens';
import { canUndoBottle, type BottleData } from './bottleStore';
import { sipsText, spanText } from './words';

const SHAPE = 'M12 2h10v6l5 5v47a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V13l5-5z';
const MIN = 60_000;

/** Daily Log's little bottle: water drops as the sips are done. */
export function BottleArt({ left }: { left: number }) {
  const { colors } = useTheme();
  const h = 50 * Math.max(0, Math.min(1, left));
  return (
    <Svg width={34} height={64} viewBox="0 0 34 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs><ClipPath id="bottleClip"><Path d={SHAPE} /></ClipPath></Defs>
      <G clipPath="url(#bottleClip)">
        <Rect x={0} y={0} width={34} height={64} fill={colors.waterSoft} />
        <Rect x={0} y={60 - h} width={34} height={h + 4} fill={colors.water} />
      </G>
      <Path d={SHAPE} fill="none" stroke={colors.text} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

type Props = {
  bottle: BottleData;
  day: string;
  now: Date;
  onSetup: () => void;
  onStart: () => void;
  /** Logs this much water: what is left to reach the step's mark. */
  onDone: (ml: number) => void;
  onFinishIn: (open: OpenBottle, choice: FinishChoice) => void;
  onFinish: () => void;
  onUndo: () => void;
};

/**
 * The water bottle, from Daily Log: start it and drink it in steps until the finish-by time. Each step logs its
 * water, and Finish logs whatever is still missing. Home and the widget show the same next step.
 */
export function BottleCard({ bottle, day, now, onSetup, onStart, onDone, onFinishIn, onFinish, onUndo }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const t0 = now.getTime();
  const { size, open, last } = bottle;
  const undo = !open && canUndoBottle(last, day, t0) ? (
    <View style={styles.undo} accessibilityLiveRegion="polite">
      <KitText style={styles.grow}>{t('waterScreen.bottle.logged', { ml: fmt(last.ml), count: last.parts })}</KitText>
      <Button small variant="ghost" label={t('water.undo')} onPress={onUndo} testID="bottle-undo" />
    </View>
  ) : null;

  if (!open) {
    return (
      <Card title={t('waterScreen.bottle.title')} testID="water-bottle">
        {undo}
        <View style={styles.row}>
          <BottleArt left={1} />
          <View style={styles.grow}>
            <KitText role="bodyBold">{size ? t('waterScreen.bottle.sized', { ml: fmt(size) }) : t('waterScreen.bottle.track')}</KitText>
            <KitText size="label" tone="text2">{size ? t('waterScreen.bottle.startHelp') : t('waterScreen.bottle.trackHelp')}</KitText>
          </View>
        </View>
        {size ? (
          <View style={styles.actions}>
            <Button label={t('waterScreen.bottle.start')} onPress={onStart} testID="bottle-start" />
            <Button variant="ghost" label={t('waterScreen.bottle.changeSize')} onPress={onSetup} />
          </View>
        ) : (
          <Button variant="secondary" label={t('waterScreen.bottle.setup')} onPress={onSetup} testID="bottle-setup" />
        )}
      </Card>
    );
  }

  const s = bottleState(open, t0, bottle.loggedMl);
  const span = Math.round((open.by - open.start) / MIN);
  const pick: FinishChoice = open.byAuto ? 'plan' : (FINISH_CHOICES.find((c) => c === span) ?? 'plan');
  const target = s.target;
  const due = !!target && target.at <= t0 + MIN;
  const doneCount = s.steps.filter((x) => x.done).length;
  return (
    <Card title={t('waterScreen.bottle.openTitle', { ml: fmt(open.size) })} testID="water-bottle">
      <View style={styles.row}>
        <BottleArt left={s.leftMl / (open.size || 1)} />
        <View style={styles.grow} accessibilityLiveRegion="polite">
          {s.finished || !target ? (
            s.stopsEarly && !s.finished ? (
              <>
                <KitText role="bodyBold">{t('waterScreen.bottle.enoughToday')}</KitText>
                <KitText size="label" tone="text2">{t('waterScreen.bottle.enoughTodayHelp')}</KitText>
              </>
            ) : (
              <>
                <KitText role="bodyBold">{t('waterScreen.bottle.allDone')}</KitText>
                <KitText size="label" tone="text2">{t('waterScreen.bottle.allDoneHelp', { ml: fmt(open.size) })}</KitText>
              </>
            )
          ) : (
            <>
              <KitText size="caption" role="bodyBold" tone="text2">{due ? t('waterScreen.now') : t('waterScreen.bottle.nextAt', { time: formatTime(new Date(target.at)) })}</KitText>
              <KitText size="subhead" role="bodyBold">{t('waterScreen.bottle.toMark', { mark: target.i + 1, time: formatTime(new Date(target.at)) })}</KitText>
              <KitText size="label" tone="text2">{`${fmt(s.targetMl)} ${t('home.ml')}, ${sipsText(t, s.targetMl)}`}</KitText>
              <KitText size="label" tone="text2">{t(s.finishMoved ? 'waterScreen.bottle.newFinish' : 'waterScreen.bottle.finishBy', { time: formatTime(new Date(s.finishAt ?? open.by)), ml: fmt(s.leftMl) })}</KitText>
              {s.stopsEarly ? (
                <KitText size="caption" tone="text3">{t('waterScreen.bottle.stopsEarly', { time: formatTime(new Date(s.finishAt ?? open.by)) })}</KitText>
              ) : open.re ? (
                <KitText size="caption" tone="text3">{t('waterScreen.bottle.respread')}</KitText>
              ) : null}
            </>
          )}
          <KitText size="caption" tone="text3">{t('waterScreen.bottle.since', { time: formatTime(new Date(open.start)), span: spanText(t, t0 - open.start) })}</KitText>
        </View>
      </View>
      <View style={styles.dots} accessible accessibilityLabel={t('waterScreen.bottle.stepsLabel', { done: doneCount, total: s.steps.length })}>
        {s.steps.map((x) => (
          <View key={x.i} style={[styles.dot, { borderRadius: radius.pill, backgroundColor: x.done ? colors.water : x.at <= t0 + MIN ? colors.accent : colors.surface2 }]} />
        ))}
      </View>
      {s.finished || !target ? (
        <Button full label={t('waterScreen.bottle.finish')} onPress={onFinish} testID="bottle-finish" />
      ) : (
        <>
          <View style={styles.actions}>
            <Button icon={Icons.Drop} label={t('waterScreen.bottle.logMl', { ml: fmt(s.targetMl) })} hint={t('waterScreen.bottle.doneHint', { ml: s.targetMl })} onPress={() => onDone(s.targetMl)} testID="bottle-done" />
            <Button variant="ghost" label={t('waterScreen.bottle.finish')} onPress={onFinish} testID="bottle-finish" />
          </View>
          <View style={styles.finishIn} accessibilityRole="radiogroup" accessibilityLabel={t('waterScreen.bottle.finishIn')} testID="bottle-finish-in">
            <KitText size="label" role="bodySemi" tone="text2">{t('waterScreen.bottle.finishIn')}</KitText>
            <View style={styles.actions}>
              {FINISH_CHOICES.map((c) => (
                <Chip key={String(c)} selected={c === pick} label={c === 'plan' ? t('waterScreen.bottle.byPlan') : t('waterScreen.bottle.byHours', { h: fmt(c / 60) })} onPress={() => { if (c !== pick) onFinishIn(open, c); }} testID={`bottle-by-${c}`} />
              ))}
            </View>
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1, gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  finishIn: { gap: 8 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  dot: { width: tokens.dot, height: tokens.dot },
});

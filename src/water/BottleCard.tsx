import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, KitText } from '../components/kit';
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
  onDone: (open: OpenBottle) => void;
  onFinishIn: (open: OpenBottle, choice: FinishChoice) => void;
  onFinish: () => void;
  onUndo: () => void;
};

/** The water bottle, from Daily Log: start it, sip it in steps until the finish-by time, then log it once. */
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

  const s = bottleState(open, t0);
  const span = Math.round((open.by - open.start) / MIN);
  const pick: FinishChoice = open.byAuto ? 'plan' : (FINISH_CHOICES.find((c) => c === span) ?? 'plan');
  const dueMl = s.dueCount > 1 ? s.steps.slice(open.done, open.done + s.dueCount).reduce((a, x) => a + x.ml, 0) : s.next?.ml ?? 0;
  const due = !!s.next && s.next.at <= t0 + MIN;
  return (
    <Card title={t('waterScreen.bottle.openTitle', { ml: fmt(open.size) })} testID="water-bottle">
      <View style={styles.row}>
        <BottleArt left={s.leftMl / (open.size || 1)} />
        <View style={styles.grow} accessibilityLiveRegion="polite">
          {s.finished ? (
            <>
              <KitText role="bodyBold">{t('waterScreen.bottle.allDone')}</KitText>
              <KitText size="label" tone="text2">{t('waterScreen.bottle.allDoneHelp', { ml: fmt(open.size) })}</KitText>
            </>
          ) : (
            <>
              <KitText size="caption" role="bodyBold" tone="text2" style={styles.upper}>{due ? t('waterScreen.now') : t('waterScreen.bottle.nextAt', { time: formatTime(new Date(s.next!.at)) })}</KitText>
              <KitText size="subhead" role="bodyBold">{`${sipsText(t, dueMl)}, ${fmt(dueMl)} ${t('home.ml')}`}</KitText>
              <KitText size="label" tone="text2">{t('waterScreen.bottle.finishBy', { time: formatTime(new Date(open.by)), ml: fmt(s.leftMl) })}</KitText>
            </>
          )}
          <KitText size="caption" tone="text3">{t('waterScreen.bottle.since', { time: formatTime(new Date(open.start)), span: spanText(t, t0 - open.start) })}</KitText>
        </View>
      </View>
      <View style={styles.dots} accessible accessibilityLabel={t('waterScreen.bottle.stepsLabel', { done: open.done, total: s.steps.length })}>
        {s.steps.map((x) => (
          <View key={x.i} style={[styles.dot, { borderRadius: radius.pill, backgroundColor: x.done ? colors.water : x.at <= t0 + MIN ? colors.accent : colors.surface2 }]} />
        ))}
      </View>
      {s.finished ? (
        <Button full label={t('waterScreen.bottle.finish')} onPress={onFinish} testID="bottle-finish" />
      ) : (
        <>
          <View style={styles.actions}>
            <Button label={t('waterScreen.bottle.done')} hint={t('waterScreen.bottle.doneHint', { ml: dueMl })} variant={due ? 'primary' : 'secondary'} onPress={() => onDone(open)} testID="bottle-done" />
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
  upper: { textTransform: 'uppercase' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  finishIn: { gap: 8 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  dot: { width: tokens.dot, height: tokens.dot },
});

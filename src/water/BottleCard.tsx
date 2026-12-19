import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, Icons, KitText, Tappable } from '../components/kit';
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

const BIG_BODY = 'M58 18 L82 18 L82 48 C82 70 118 78 118 108 L118 270 Q118 288 100 288 L40 288 Q22 288 22 270 L22 108 C22 78 58 70 58 48 Z';

/** Marks on the big bottle: one every 100 ml, a number every 200 ml. */
export function bottleMarks(size: number): { ml: number; long: boolean }[] {
  const out: { ml: number; long: boolean }[] = [];
  for (let m = 100; m < size; m += 100) out.push({ ml: m, long: (m / 100) % 2 === 0 });
  return out;
}

/** Daily Log Next PR 41: the big bottle on the open bottle card. The water drains as you drink. `left` is 0 to 1. */
export function BigBottle({ left, size }: { left: number; size: number }) {
  const { colors } = useTheme();
  const f = Math.max(0, Math.min(1, left));
  const y = 288 - f * 218;
  return (
    <Svg width={84} height={148} viewBox="-6 0 170 300" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="bottle-big">
      <Defs><ClipPath id="bigBottleClip"><Path d={BIG_BODY} /></ClipPath></Defs>
      <G clipPath="url(#bigBottleClip)">
        <Rect x={22} y={60} width={96} height={228} fill={colors.waterSoft} opacity={0.35} />
        <Rect x={22} y={y} width={96} height={300 - y} fill={colors.water} />
      </G>
      <Path d={BIG_BODY} fill="none" stroke={colors.text2} strokeWidth={3} strokeLinejoin="round" />
      <Rect x={52} y={4} width={36} height={14} rx={4} fill={colors.text2} />
      {bottleMarks(size).map((m) => {
        const my = 288 - (m.ml / size) * 218;
        return (
          <G key={m.ml}>
            <Line x1={122} x2={m.long ? 134 : 128} y1={my} y2={my} stroke={colors.text3} strokeWidth={2} />
            {m.long ? <SvgText x={137} y={my + 4} fontSize={11} fill={colors.text3}>{String(m.ml)}</SvgText> : null}
          </G>
        );
      })}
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
  /** "Drank it" held down: change the amount (gets the step's planned ml). */
  onHoldDone?: (ml: number) => void;
  /** All sips done: finish this bottle and start a new one. */
  onStartNew?: () => void;
};

/**
 * The water bottle, from Daily Log: start it and drink it in steps until the finish-by time. Each step logs its
 * water, and Finish logs whatever is still missing. Home and the widget show the same next step.
 */
export function BottleCard({ bottle, day, now, onSetup, onStart, onDone, onFinishIn, onFinish, onUndo, onHoldDone, onStartNew }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  // The steps list starts closed, like Daily Log Next: open it only when you want it.
  const [stepsOpen, setStepsOpen] = useState(false);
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
        <BigBottle left={s.leftMl / (open.size || 1)} size={open.size} />
        <View style={styles.grow} accessibilityLiveRegion="polite">
          <KitText role="bodyBold">{t('waterScreen.bottle.leftOf', { left: fmt(s.leftMl), size: fmt(open.size) })}</KitText>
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
      {s.steps.length ? (
        <View>
          <Tappable label={`${t('waterScreen.bottle.stepsTitle')}, ${t('waterScreen.bottle.stepsDone', { done: doneCount, total: s.steps.length })}`} state={{ expanded: stepsOpen }} onPress={() => setStepsOpen((v) => !v)} style={styles.fold} testID="bottle-steps-toggle">
            <View style={styles.grow}>
              <KitText role="bodySemi">{t('waterScreen.bottle.stepsTitle')}</KitText>
              <KitText size="caption" tone="text2">{t('waterScreen.bottle.stepsDone', { done: doneCount, total: s.steps.length })}</KitText>
            </View>
            {stepsOpen ? <Icons.CaretDown size={tokens.iconSm} color={colors.text2} /> : <Icons.CaretRight size={tokens.iconSm} color={colors.text2} />}
          </Tappable>
          {stepsOpen ? (
            <View style={styles.list} testID="bottle-steps">
              {s.steps.map((x) => (
                <View key={x.i} style={styles.stepRow}>
                  <KitText size="label" tone="text2" style={styles.stepTime}>{formatTime(new Date(x.at))}</KitText>
                  <KitText size="label" role={target && x.i === target.i ? 'bodyBold' : 'body'} style={styles.grow}>{`${t('waterScreen.bottle.stepRow', { n: x.i + 1 })} · ${fmt(x.ml)} ${t('home.ml')}`}</KitText>
                  {x.done ? <KitText size="caption" tone="good">{t('waterScreen.bottle.stepDone')}</KitText> : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {s.finished || !target ? (
        <View style={styles.actions}>
          <Button label={t('waterScreen.bottle.finish')} onPress={onFinish} testID="bottle-finish" />
          {!s.stopsEarly || s.finished ? <Button variant="secondary" label={t('waterScreen.bottle.startNew')} onPress={() => onStartNew?.()} testID="bottle-start-new" /> : null}
        </View>
      ) : (
        <>
          <View style={styles.actions}>
            <Button icon={Icons.Drop} label={t('waterScreen.bottle.logMl', { ml: fmt(s.targetMl) })} hint={t('waterScreen.bottle.holdHint', { ml: s.targetMl })} onPress={() => onDone(s.targetMl)} onLongPress={onHoldDone ? () => onHoldDone(s.targetMl) : undefined} testID="bottle-done" />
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
  fold: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: tokens.tap },
  list: { gap: 8, paddingTop: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepTime: { minWidth: 72 },
});

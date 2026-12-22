// The words of the bottle plan card, from Daily Log Next (lib/water/bottleSteps.ts bottleStepText, bottleStepSub,
// bottleStepLabel and features/water/Tank.tsx BottlePace): the small label (Catch up / Now / Next), the step
// ("Drink to mark 2 by 11:30 am", or "Drink 180 ml now" when catching up) and the line under it.
import type { TFunction } from 'i18next';
import { formatTime } from '../lib/water';
import { DEFAULT_GAP_MIN, STEP_MAX_ML, type BottleState, type OpenBottle } from '../logic/bottle';

const MIN = 60_000;

export type BottleStepWords = { label: string; title: string; sub: string; catchUp: boolean; due: boolean };

/** Catching up: the bottle was planned again because a step was late, and the step to drink is one of the new ones. */
export function isCatchingUp(open: OpenBottle, s: BottleState): boolean {
  return !!open.re && !!s.target && s.target.i >= open.re.kept;
}

/** ml that can stay in the bottle when no step comes in the 2 hours before bed. */
export function shortMl(open: OpenBottle, s: BottleState): number {
  const last = s.steps[s.steps.length - 1];
  return s.stopsEarly ? Math.max(0, open.size - (last ? last.mark : 0)) : 0;
}

export function bottleStepWords(t: TFunction, fmt: (n: number) => string, open: OpenBottle, s: BottleState, nowMs: number): BottleStepWords | null {
  const target = s.target;
  if (!target || s.finished) return null;
  const due = target.at <= nowMs + MIN;
  const catchUp = isCatchingUp(open, s);
  const at = formatTime(new Date(target.at));
  const end = formatTime(new Date(s.finishAt ?? open.by));
  const ml = fmt(s.targetMl);
  const title = catchUp
    ? (due ? t('waterScreen.bottlePlan.drinkNow', { ml }) : t('waterScreen.bottlePlan.drinkBy', { ml, time: at }))
    : t('waterScreen.bottle.toMark', { mark: target.i + 1, time: at });
  const short = shortMl(open, s);
  const tail = short > 0 ? t('waterScreen.bottlePlan.shortTail', { time: end, ml: fmt(short) }) : '';
  let sub: string;
  if (catchUp) {
    const head = t('waterScreen.bottlePlan.catchingUp', { left: fmt(s.leftMl), max: fmt(STEP_MAX_ML), gap: open.re?.gap ?? open.gap ?? DEFAULT_GAP_MIN });
    sub = `${head} ${tail || (s.finishMoved ? t('waterScreen.bottlePlan.newFinish', { time: end }) : t('waterScreen.bottlePlan.doneBy', { time: end }))}`;
  } else if (tail) {
    sub = `${t('waterScreen.bottlePlan.fromBottle', { ml, size: fmt(open.size) })} ${tail}`;
  } else {
    sub = t('waterScreen.bottlePlan.stepSub', { ml, time: end, left: fmt(s.leftMl) });
  }
  const label = catchUp ? t('waterScreen.bottlePlan.catchUp') : due ? t('waterScreen.bottlePlan.now') : t('waterScreen.bottlePlan.next');
  return { label, title, sub, catchUp, due };
}

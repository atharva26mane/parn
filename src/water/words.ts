import type { TFunction } from 'i18next';
import { sips } from '../logic/bottle';
import type { UrineNudge } from '../logic/urine';
import { formatTime } from '../lib/water';

/** "6 to 7 sips". */
export function sipsText(t: TFunction, ml: number): string {
  const s = sips(ml);
  return t('waterScreen.sips', { lo: s.lo, hi: s.hi });
}

/** "in 20 min" or "in 1 h 15 min". */
export function inText(t: TFunction, ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return t('waterScreen.inMin', { m });
  const h = Math.floor(m / 60);
  return m % 60 ? t('waterScreen.inHourMin', { h, m: m % 60 }) : t('waterScreen.inHour', { h });
}

/** "45 min" or "1 h 20 min". */
export function spanText(t: TFunction, ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return t('waterScreen.min', { m });
  const h = Math.floor(m / 60);
  return m % 60 ? t('waterScreen.hourMin', { h, m: m % 60 }) : t('waterScreen.hour', { h });
}

/** Why the next sip moved after a urine log: "Moved sooner: darker urine at 2:10 pm". */
export function urineWhy(t: TFunction, n: UrineNudge): string {
  return n.dir === 'sooner' ? t('waterScreen.urine.whySooner', { time: formatTime(n.at) }) : t('waterScreen.urine.whyLater', { time: formatTime(n.at), count: n.count });
}

import type { TFunction } from 'i18next';
import type { CheckIn } from '../db/types';
import { summarize } from './logic';

/** The one-line History summary, or null when there is nothing to show. */
export function summaryLine(t: TFunction, row: CheckIn | null): string | null {
  const s = summarize(row);
  if (!s) return null;
  if (s.kind === 'skipped') return t('checkin.summary.skipped');
  const n = s.wakeups;
  const woke = n === null ? '–' : n === 0 ? t('checkin.summary.wokeNone') : n === 1 ? t('checkin.summary.wokeOne') : n >= 4 ? t('checkin.summary.wokeFour') : t('checkin.summary.wokeMany', { count: n });
  if (s.nightWater) return t('checkin.summary.lineNight', { sleep: s.sleep ?? '–', woke, water: t(`checkin.nightWater.${s.nightWater}`) });
  return t('checkin.summary.line', {
    sleep: s.sleep ?? '–',
    woke,
    breakfast: s.breakfast ? t(`checkin.summary.breakfast.${s.breakfast}`) : '–',
    energy: s.energy ?? '–',
  });
}

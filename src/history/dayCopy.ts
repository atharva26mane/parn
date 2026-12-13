// Daily Log Next's "Copy this day" and "Copy last 7 days" text, from Parn's records loaded as its diary.
import { formatDayForCopy, type CopyDeps } from '../dln/copy/dayCopy';
import { COPY_CATS } from '../dln/fromParn';
import { extractWaterMl, getWaterTotal } from '../dln/history/water';
import type { AllData } from '../dln/storage/types';

export const copyDeps = (goal: number): CopyDeps => ({ waterMl: extractWaterMl, waterTotal: getWaterTotal, cats: COPY_CATS, goal });

/** One day's block, as Daily Log Next copies it. */
export const dayCopyText = (data: AllData, key: string, goal: number, now: Date = new Date()) => formatDayForCopy(data, key, now, copyDeps(goal));

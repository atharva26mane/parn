// The water total used by History, badges, the weekly summary and Insights.
// The water area owns the real port (`src/lib/water/amount.ts`: extractWaterMl, getWaterTotal); this file only
// re-exports it with a looser input type, so there is one copy of the rule.
import type { Entry } from '../storage/types';
import { extractWaterMl, getWaterTotal as waterTotal } from '../water/amount';

export { extractWaterMl };

export type WaterTotalFn = (entries: readonly Pick<Entry, 'cat' | 'text'>[]) => number;

export const getWaterTotal: WaterTotalFn = (entries) => waterTotal(entries as readonly Entry[]);

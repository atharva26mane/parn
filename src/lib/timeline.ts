import type { WaterLog } from '../db/types';
import type { Plan } from '../plan';
import { formatTime } from './water';

export type TimelineRow = { key: string; status: 'done' | 'next' | 'upcoming'; ml: number; time: string };

/** Today's water as one list: what you drank (oldest first), the next sip, then the sips planned after it. */
export function buildTimeline(logs: Pick<WaterLog, 'id' | 'amount_ml' | 'logged_at'>[], plan: Pick<Plan, 'nextSip' | 'slots' | 'state'>): TimelineRow[] {
  const done = [...logs]
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at))
    .map<TimelineRow>((l) => ({ key: `log-${l.id}`, status: 'done', ml: l.amount_ml, time: formatTime(new Date(l.logged_at)) }));
  const next = plan.nextSip;
  const planned: TimelineRow[] = [];
  if (next && (plan.state === 'active' || plan.state === 'beforeWake')) {
    planned.push({ key: `next-${next.at.getTime()}`, status: 'next', ml: next.ml, time: formatTime(next.at) });
    for (const s of plan.slots) {
      if (s.at.getTime() === next.at.getTime()) continue;
      planned.push({ key: `slot-${s.at.getTime()}`, status: 'upcoming', ml: s.ml, time: formatTime(s.at) });
    }
  }
  return [...done, ...planned];
}

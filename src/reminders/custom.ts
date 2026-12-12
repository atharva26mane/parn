import type { CustomReminder } from '../db/types';

export const CUSTOM_PREFIX = 'custom:';
export type CustomPlan = { id: string; title: string; kind: 'date'; at: Date } | { id: string; title: string; kind: 'daily'; hour: number; minute: number };

/** What should be scheduled on the phone for the person's own reminders. Past one-off reminders are dropped. */
export function planCustom(rows: CustomReminder[], now: Date): CustomPlan[] {
  const out: CustomPlan[] = [];
  for (const r of rows) {
    if (r.deleted_at) continue;
    const [hour, minute] = r.time.split(':').map(Number);
    if (r.repeat === 'daily') { out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, kind: 'daily', hour, minute }); continue; }
    if (!r.once_day_key) continue;
    const [y, m, d] = r.once_day_key.split('-').map(Number);
    const at = new Date(y, m - 1, d, hour, minute, 0, 0);
    if (at.getTime() > now.getTime()) out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, kind: 'date', at });
  }
  return out;
}

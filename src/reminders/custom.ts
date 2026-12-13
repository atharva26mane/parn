import type { CustomReminder } from '../db/types';

export const CUSTOM_PREFIX = 'custom:';
export const CUSTOM_SNOOZE_PREFIX = 'customsnooze:';
export const CUSTOM_SNOOZE_MINUTES = 10;
/** style: the reminder's own alert choice; null follows Settings → Alerts → Reminders. */
type Own = { id: string; title: string; style: 'call' | 'normal' | null };
export type CustomPlan = (Own & { kind: 'date'; at: Date }) | (Own & { kind: 'daily'; hour: number; minute: number });

/** What should be scheduled on the phone for the person's own reminders. Past one-off reminders are dropped. */
export function planCustom(rows: CustomReminder[], now: Date): CustomPlan[] {
  const out: CustomPlan[] = [];
  for (const r of rows) {
    if (r.deleted_at) continue;
    const [hour, minute] = r.time.split(':').map(Number);
    const style = r.alert_style === 'call' || r.alert_style === 'normal' ? r.alert_style : null;
    if (r.repeat === 'daily') { out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, style, kind: 'daily', hour, minute }); continue; }
    if (!r.once_day_key) continue;
    const [y, m, d] = r.once_day_key.split('-').map(Number);
    const at = new Date(y, m - 1, d, hour, minute, 0, 0);
    if (at.getTime() > now.getTime()) out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, style, kind: 'date', at });
  }
  return out;
}

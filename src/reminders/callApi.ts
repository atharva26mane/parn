import i18n from '../i18n';
import type { ReminderData } from './actions';
import { cancelCall, scheduleCall, scheduledCalls } from './call';
import { callSpec, type CallLook } from './callSpec';
import { REMINDER_PREFIX } from './planner';
import type { NotificationsApi, ScheduledInfo } from './scheduler';

/** A short fingerprint of the look, so a theme or stop-time change re-sends water alerts that are otherwise the same. */
export function lookSig(look: CallLook): string {
  return [look.stopMs, look.mode, look.light.accent, look.dark.accent, look.light.bg, look.dark.bg].join('|');
}

/**
 * Water sips as call-like alerts: the same interface the planner already reconciles against (expoApi), backed by
 * the native call alarms instead of notifications. Done logs the sip, Snooze brings it back in 15 minutes.
 */
export function callWaterApi(look: CallLook): NotificationsApi {
  const sig = lookSig(look);
  return {
    async listScheduled(): Promise<ScheduledInfo[]> {
      return scheduledCalls(REMINDER_PREFIX).map((c) => {
        const d = (c.data ?? {}) as Partial<ReminderData> & { v?: string };
        // A different look counts as a different language, so reconcile sends it again.
        return { id: c.id, at: c.at, ml: d.ml ?? 0, lang: d.v === sig ? d.lang ?? '' : '' };
      });
    },
    async schedule(item) {
      const t = i18n.getFixedT(item.lang);
      const data: ReminderData & { v: string } = { userId: item.userId, slot: item.slot, ml: item.ml, lang: item.lang, notAfter: item.notAfter.getTime(), v: sig };
      scheduleCall(item.id, item.at, false, callSpec(look, { title: item.title, body: item.body, done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze') }, data));
    },
    async cancel(ids) {
      ids.forEach(cancelCall);
    },
  };
}

import i18n from '../i18n';
import type { ReminderData } from './actions';
import { cancelCall, scheduleCall, scheduledCalls } from './call';
import { callSpec, type CallLook } from './callSpec';
import { REMINDER_PREFIX } from './planner';
import type { Content, NotificationsApi, ScheduledInfo } from './scheduler';

/** A short fingerprint of the look, so a theme or stop-time change re-sends water alerts that are otherwise the same. */
export function lookSig(look: CallLook): string {
  return [look.stopMs, look.mode, look.light.accent, look.dark.accent, look.light.bg, look.dark.bg].join('|');
}

const textOf = (c: Content) => `${c.title}\n${c.body}`;

/**
 * Water sips as call-like alerts: the same interface the planner already reconciles against (expoApi), backed by
 * the native call alarms instead of notifications. Drank it logs the sip, Snooze 10 min brings it back.
 */
export function callWaterApi(look: CallLook): NotificationsApi {
  const sig = lookSig(look);
  return {
    async listScheduled(): Promise<ScheduledInfo[]> {
      return scheduledCalls(REMINDER_PREFIX).map((c) => {
        const d = (c.data ?? {}) as Partial<ReminderData> & { v?: string; tx?: string };
        // A different look counts as a different language, so reconcile sends it again; so do older words (no tx).
        return { id: c.id, at: c.at, ml: d.ml ?? 0, lang: d.v === sig ? d.lang ?? '' : '', text: d.tx ?? '', firstAt: typeof d.firstAt === 'number' ? d.firstAt : undefined };
      });
    },
    async schedule(item) {
      const t = i18n.getFixedT(item.lang);
      const data: ReminderData & { v: string; tx: string } = { userId: item.userId, slot: item.slot, ml: item.ml, lang: item.lang, notAfter: item.notAfter.getTime(), go: 'water', v: sig, tx: textOf(item) };
      if (item.firstAt) data.firstAt = item.firstAt;
      scheduleCall(item.id, item.at, false, callSpec(look, { title: item.title, body: item.body, done: t('reminders.actions.drankIt'), snooze: t('reminders.actions.snooze10'), kicker: t('glue.kicker.water') }, data));
    },
    async cancel(ids) {
      ids.forEach(cancelCall);
    },
    textOf: (_at, c) => textOf(c),
  };
}

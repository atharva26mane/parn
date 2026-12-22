// The line a water widget shows after its "Drank" button: what was logged (with Undo for 5 seconds), removed,
// or why nothing was logged. Shared by the Next sip, Timeline and water widgets.
import type { TFunction } from 'i18next';
import { formatTime } from '../lib/water';
import { cupCode } from '../water/dayBar';
import type { SipNoticeReason } from './sipAction';

/** Widget click actions for "Drank X ml" and its Undo (the handlers live in sipAction.ts). */
export const SIP_LOG = 'SIP_LOG';
export const SIP_UNDO = 'SIP_UNDO';
/** Undo stays for 5 seconds after a tap, like the app. */
export const SIP_UNDO_MS = 5_000;

export type SipNote =
  | { kind: 'hint' }
  | { kind: 'logged'; id: string; ml: number; at: number; key: string; undo: boolean }
  | { kind: 'removed' }
  | { kind: 'notice'; reason: SipNoticeReason }
  | { kind: 'failed' };

/** The note's words, or null for the plain hint (the widget's own line shows then). */
export function sipNoteLine(note: SipNote, t: TFunction): string | null {
  switch (note.kind) {
    case 'logged': return t('widget.quick.logged', { ml: note.ml, time: formatTime(new Date(note.at)) });
    case 'removed': return t('water.undone');
    case 'failed': return t('widget.quick.failed');
    case 'notice': return note.reason === 'signed_out' ? t('widget.start') : t(`widget.notice.${note.reason}`);
    default: return null;
  }
}

/** First letter up, for a word that starts a line ("a glass" becomes "A glass"). Hindi and Marathi are unchanged. */
export const cap = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "A glass", "Half a glass": the sip in everyday words (Daily Log's cup words). */
export function cupWords(t: TFunction, ml: number): string {
  const code = cupCode(ml);
  return code ? cap(t(`waterScreen.cup.${code}`)) : t('waterScreen.mlValue', { ml });
}

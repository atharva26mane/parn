// The note each water widget shows after its "Drank" button, by widget id, so a redraw from anywhere (the app, a
// notification button, the 15-minute tick) keeps "Logged 250 ml at 14:12" and Undo on the widget that was tapped.
// Lives only as long as the JS process; a fresh process simply shows the plain widget.
import { SIP_UNDO_MS } from './sipNote';
import type { SipNote } from './sipNote';

/** A note stays on its widget this long; Undo goes after 5 seconds. */
export const NOTE_SHOW_MS = 10 * 60_000;

const notes = new Map<number, { note: SipNote; at: number }>();

export function setSipNote(widgetId: number, note: SipNote, now: number = Date.now()): void {
  if (note.kind === 'hint') notes.delete(widgetId);
  else notes.set(widgetId, { note, at: note.kind === 'logged' ? note.at : now });
}

/** The note to draw on this widget now: Undo only within its 5 seconds, nothing after 10 minutes. */
export function sipNoteFor(widgetId: number, now: number = Date.now()): SipNote {
  const n = notes.get(widgetId);
  if (!n || now - n.at > NOTE_SHOW_MS || now < n.at - 60_000) return { kind: 'hint' };
  if (n.note.kind === 'logged' && n.note.undo && now - n.note.at >= SIP_UNDO_MS) return { ...n.note, undo: false };
  return n.note;
}

/** Tests only. */
export function clearSipNotes(): void {
  notes.clear();
}

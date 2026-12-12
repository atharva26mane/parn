// Makes one chat card real when the person taps Add or Apply. A change is checked again against the
// app as it is now: if the entry moved on since the card was made, nothing happens and the card says so.
import { getDb } from '../db';
import { saveOps, undoSaved } from '../home/saveCards';
import { isRefusal, planAction, type Refusal } from '../logic/ai/actions';
import { applyChange, type UiSetters, type Undo } from './apply';
import { parnCheck } from './checks';
import type { ChatState } from './state';
import type { Proposal } from './turn';

export type CardResult = { ok: true; undo: Undo } | { ok: false; refusal?: Refusal; stale?: boolean };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export async function applyCard(userId: string, card: Proposal, loadState: () => Promise<ChatState>, ui: UiSetters): Promise<CardResult> {
  if (card.kind === 'save') {
    const saved = await saveOps(userId, [card.op]);
    return { ok: true, undo: () => undoSaved(userId, saved) };
  }
  const fresh = await loadState();
  const plan = planAction(card.raw, fresh.snapshot);
  if (isRefusal(plan)) return { ok: false, refusal: plan };
  const no = parnCheck(plan, fresh);
  if (no) return { ok: false, refusal: no };
  if (!same(plan.before, card.planned.before) || !same(plan.after, card.planned.after)) return { ok: false, stale: true };
  const db = await getDb();
  return { ok: true, undo: await applyChange(db, userId, plan, fresh, ui) };
}

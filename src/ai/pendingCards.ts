// What a correction in the chat works on: the last answer's cards that still wait for Add, and the questions
// the chat asked lately (each correction question is asked at most once). Pure, for ChatScreen.
import type { SaveOp } from '../home/cardSave';
import type { AiMsg } from './turn';

type ChatItem = { id: number; role: 'user'; text: string } | { id: number; role: 'ai'; msg: AiMsg };
export type CardMark = { msg: number; card: number };

/**
 * The save cards of the last answer that showed cards (within the last 6 messages), still waiting for Add. Empty
 * when that answer has none waiting, or also waits on a change card.
 */
export function recentPending(items: readonly ChatItem[]): { ops: SaveOp[]; marks: CardMark[] } {
  for (let i = items.length - 1; i >= 0 && i >= items.length - 6; i--) {
    const it = items[i];
    if (it.role !== 'ai' || !it.msg.proposals?.length) continue;
    const ops: SaveOp[] = [];
    const marks: CardMark[] = [];
    for (const [card, p] of it.msg.proposals.entries()) {
      if (p.status !== 'pending') continue;
      if (p.kind !== 'save') return { ops: [], marks: [] };
      ops.push(p.op);
      marks.push({ msg: it.id, card });
    }
    return { ops, marks };
  }
  return { ops: [], marks: [] };
}

/** Which correction questions ('what', 'meal') the chat asked in its last few answers. */
export function askedLately(items: readonly ChatItem[]): string[] {
  const keys = items.slice(-8).flatMap((it) => (it.role === 'ai' ? (it.msg.say ?? []).map((s) => s.key) : []));
  return [...(keys.includes('ai.fix.askWhat') ? ['what'] : []), ...(keys.includes('ai.fix.askMeal') ? ['meal'] : [])];
}

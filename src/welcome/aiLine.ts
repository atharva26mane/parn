// The welcome's AI line of the day (Daily Log Next welcome.messageAsync): with AI help on, the AI writes one short
// good-morning line from a few facts about yesterday, once a day; the answer is kept for the day on this phone.
// With AI off, or when the AI fails or gives a line that does not pass DLN's cleanAiLine, the fixed line stays.
import type { Invoke } from '../ai/client';
import { callAi } from '../ai/client';
import { getAiOn } from '../ai/aiPrefs';
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { dayTotal, getDailyGoal } from '../db/water';
import { getSleepRecord } from '../db/wellbeing';
import { shiftKey } from '../lib/water';
import { dayKey } from '../lib/day';
import { aiLineRequest } from '../dln/welcome/state';
import { cleanAiLine, summaryOf } from '../dln/welcome/core';

/** Daily Log Next's short AI timeout for the line (its AI_TIMEOUT_MS). */
export const LINE_TIMEOUT_MS = 8000;

const key = (userId: string) => `welcome_ai_line:${userId}`;

type Kept = { k: string; text: string };

/** The AI line kept for `day`, or null. */
export async function keptAiLine(db: Db, userId: string, day: string): Promise<string | null> {
  try {
    const v = JSON.parse((await getSetting(db, key(userId))) ?? 'null') as Kept | null;
    return v && v.k === day && typeof v.text === 'string' ? v.text : null;
  } catch {
    return null;
  }
}

export type LineFacts = { sleep: string; waterMl: number; goalMl: number; doneYesterday: number; openToday: number };

/** DLN yesterdayFacts, from Parn's records: "Sleep the night before: … Water: 1800 of 2500 ml. To-dos: 2 done yesterday, 1 open today." */
export function factsText(f: LineFacts): string {
  const bits: string[] = [];
  if (f.sleep) bits.push(`Sleep the night before: ${f.sleep}.`);
  bits.push(`Water: ${f.waterMl} of ${f.goalMl} ml.`);
  bits.push(`To-dos: ${f.doneYesterday} done yesterday, ${f.openToday} open today.`);
  return bits.join(' ');
}

/** The few facts about yesterday the AI gets. Nothing else leaves the phone. */
export async function yesterdayFacts(db: Db, userId: string, today: string): Promise<LineFacts> {
  const y = shiftKey(today, -1);
  const [rec, waterMl, goalMl, todos] = await Promise.all([
    getSleepRecord(db, userId, y),
    dayTotal(db, userId, y),
    getDailyGoal(db, userId),
    db.all<{ done: number; done_at: string | null; due_day_key: string }>('SELECT done, done_at, due_day_key FROM todos WHERE user_id = ? AND deleted_at IS NULL', [userId]),
  ]);
  const sleep = summaryOf(rec);
  let doneYesterday = 0;
  let openToday = 0;
  for (const t of todos) {
    if (t.done && t.done_at && dayKey(t.done_at) === y) doneYesterday++;
    else if (!t.done && t.due_day_key <= today) openToday++;
  }
  return { sleep, waterMl: Math.round(waterMl), goalMl, doneYesterday, openToday };
}

/**
 * Today's AI line: the kept one, or a new one asked once (only with AI help on). Null when AI is off, the app is not
 * in English (DLN's prompt and its health-word filter are English only), or the AI fails or its line is refused.
 * Without `invoke`, the app's own AI function is loaded only once a call is really made.
 */
export async function askWelcomeLine(db: Db, userId: string, now: Date, lang: string, invoke?: Invoke): Promise<string | null> {
  if (!lang.startsWith('en')) return null;
  if (!(await getAiOn(db, userId))) return null;
  const today = dayKey(now);
  const kept = await keptAiLine(db, userId, today);
  if (kept) return kept;
  const facts = factsText(await yesterdayFacts(db, userId, today));
  const req = aiLineRequest(facts);
  const a = await callAi(invoke ?? appInvoke(), { contents: [{ role: 'user', parts: req.contents[0].parts }], generationConfig: { temperature: req.generationConfig.temperature } }, LINE_TIMEOUT_MS);
  const line = 'text' in a ? cleanAiLine(a.text) : null;
  if (line) await setSetting(db, key(userId), JSON.stringify({ k: today, text: line } satisfies Kept));
  return line;
}

/** The app's own AI function, loaded only when the line is asked for. */
export function appInvoke(): Invoke {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('../ai/invoke') as typeof import('../ai/invoke')).supabaseInvoke;
}

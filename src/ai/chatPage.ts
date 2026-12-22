// Small rules of Daily Log Next's AI page (src/lib/ai/page.ts and src/lib/ai/suggest.ts there):
// the greeting in an empty chat, the suggested replies over the typing bar and their icons.
// Logic only; ChatScreen draws it.

/** The greeting in the middle of an empty chat: an i18n key for the time of day, with the name when known. */
export function helloKey(now: Date): 'stillUp' | 'morning' | 'afternoon' | 'evening' {
  const h = now.getHours();
  return h < 4 ? 'stillUp' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

export type ChipIcon = 'drop' | 'sun' | 'bell' | 'check' | 'list' | 'chart';
/** One suggested reply: an i18n label key with its params, and the words it sends (English, so the phone reader understands them). */
export type SuggestChip = { key: string; params?: Record<string, string | number>; text: string; skip?: boolean; icon: ChipIcon | null };

export type SuggestInput = {
  now: Date;
  /** The last answer's words (English), to offer "Now" after "what time" and amounts after "how much water". */
  lastAiText?: string;
  /** Cards still waiting for Add or Skip, in the whole chat. */
  pending: { change: boolean }[];
  /** Times of today's water logs, in minutes since midnight. */
  waterTimes: number[];
  /** Was anything said yet? */
  empty: boolean;
  /** Plan mode (the Plan chip): an empty chat offers goals to plan. */
  planMode?: boolean;
};

/** Icon by what a chip does (Daily Log Next's chipIcon, by its words there). */
const ICON: Record<string, ChipIcon | null> = { yesOne: 'check', yesApply: 'check', yesAll: 'check', skip: null, now: 'bell', ml250: 'drop', ml500: 'drop', water: 'drop', reminder: 'bell', plan: 'sun', today: 'list', planGain: null, planSleep: null, planWater: 'drop' };

/** Suggested replies, made from the chat and today's logs with no AI call, at most 3 (Daily Log Next's aiSuggest). */
export function suggestChips(c: SuggestInput): SuggestChip[] {
  const out: SuggestChip[] = [];
  const add = (key: string, text: string, extra: Partial<SuggestChip> = {}) => {
    if (out.length < 3 && !out.some((x) => x.key === key)) out.push({ key, text, icon: ICON[key] ?? null, ...extra });
  };
  if (c.pending.length) {
    add(c.pending.length > 1 ? 'yesAll' : c.pending[0].change ? 'yesApply' : 'yesOne', 'yes');
    add('skip', '', { skip: true });
    return out;
  }
  // Plan mode on an empty chat: three goals to plan (Daily Log Next's aiSuggest with planMode).
  if (c.planMode && c.empty) {
    add('planGain', 'I want to gain 3 kg in 3 months');
    add('planSleep', 'I want to sleep before 11 pm every day');
    add('planWater', 'I want to drink my full water goal every day for a month');
    return out;
  }
  const d = c.now;
  const last = c.lastAiText ?? '';
  if (/what time|which time/i.test(last)) {
    const h = d.getHours();
    const time = `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
    add('now', time, { params: { time } });
  }
  if (/how much water/i.test(last)) {
    add('ml250', 'water 250');
    add('ml500', 'water 500');
  }
  const hr = d.getHours();
  if (hr >= 6 && hr < 22) {
    const nowM = hr * 60 + d.getMinutes();
    if (!c.waterTimes.length || nowM - Math.max(...c.waterTimes) >= 120) add('water', 'water 250');
  }
  add('reminder', 'Remind me to take my vitamin at 9 am');
  add('plan', 'How is my plan today?');
  add('today', 'What did I log today?');
  return out;
}

/** Meal word for a food card by the hour it was eaten (Daily Log Next's meal()). */
export function mealOfHour(h: number): 'breakfast' | 'lunch' | 'snack' | 'dinner' {
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner';
}

/** Food card chips: split on , + & "and" "with"; at most 6. */
export function foodChips(text: string): string[] {
  return text.split(/\s*(?:,|\+|&|\band\b|\bwith\b)\s*/i).map((x) => x.trim()).filter(Boolean).slice(0, 6);
}

/** The line under the greeting: what to say in a normal chat, or what to plan in plan mode (Daily Log Next's hello().p). */
export function helloSubKey(planMode: boolean): 'whatHappened' | 'planHello' {
  return planMode ? 'planHello' : 'whatHappened';
}

/** A plan card shows at most 9 of its steps (Daily Log Next's ChatLog). */
export const PLAN_STEPS_MAX = 9;

/**
 * A waiting one-time reminder card whose time today has already gone (Daily Log Next's timePassed):
 * the card asks "Today has passed: set for tomorrow?". A daily reminder or a meal-linked one starts at its next time.
 * A time from midnight to 4 AM belongs to tonight, still ahead.
 */
export function reminderPassed(r: { time: string; repeat: string; link?: unknown }, now: Date, tomorrow?: boolean): boolean {
  if (tomorrow || r.repeat !== 'once' || r.link) return false;
  const m = /^(\d{1,2}):(\d{2})$/.exec(r.time);
  if (!m) return false;
  const h = Number(m[1]);
  const at = new Date(now);
  at.setHours(h, Number(m[2]), 0, 0);
  if (h < 4 && now.getHours() >= 4) at.setDate(at.getDate() + 1);
  return at.getTime() <= now.getTime();
}

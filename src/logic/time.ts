// Reading clock times and dates out of a sentence. Code works these out; the AI never guesses them.
// Ported from Daily Log (index.html findTimes / replyTimes / parseWhen, Dec 2026).
import { dateToKey, keyToDate, pad2, shiftKey, weekday } from './dates';
import { dueFor } from './todoDue';

export type FoundTime = {
  /** 'HH:MM', 24-hour */
  time: string;
  /** No am/pm and no 24-hour hint ("at 3.45"): 1 to 6 were read as pm. */
  ambiguous: boolean;
  /** Where in the sentence it was found. */
  at: number;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };

/** Every clock time in a sentence, in order. */
export function findTimes(raw: string): FoundTime[] {
  const t =
    ' ' +
    String(raw || '')
      .toLowerCase()
      .replace(/(\d)\.([0-5]\d)(?=\s*[ap]\.?m\b)/g, '$1:$2') // 3.45 pm -> 3:45 pm
      .replace(/(\b(?:at|by|@)\s*\d{1,2})\.([0-5]\d)\b/g, '$1:$2') // at 3.45 -> at 3:45
      .replace(/[.,!?]/g, ' ') +
    ' ';
  const found: FoundTime[] = [];
  const evening = /\b(evening|afternoon|night|tonight)\b/.test(t);
  const morning = /\bmorning\b/.test(t);

  function put(at: number, hIn: number, mi: number, ap: string, bare = false): void {
    let h = hIn;
    if (mi < 0 || mi > 59) return;
    let amb = false;
    if (ap) {
      if (h < 1 || h > 12) return;
      h = (h % 12) + (ap === 'p' ? 12 : 0);
    } else if (bare) {
      if (h < 0 || h > 23) return;
      if (h >= 1 && h <= 12) {
        if (morning) h = h % 12;
        else if (evening) h = (h % 12) + 12;
        else {
          amb = true;
          if (h <= 6) h += 12;
        }
      }
    } else if (h < 0 || h > 23) return;
    found.push({ time: `${pad2(h)}:${pad2(mi)}`, ambiguous: amb, at });
  }

  let m: RegExpExecArray | null;
  let re = /\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\b/g;
  while ((m = re.exec(t))) put(m.index, +m[1], +(m[2] || 0), m[3]);

  re = /\b(0\d|1[3-9]|2[0-3]|[01]?\d):([0-5]\d)\b(?!\s*[ap]\.?m)/g;
  while ((m = re.exec(t))) {
    const h0 = +m[1];
    const lead = /^0\d$/.test(m[1]);
    put(m.index, h0, +m[2], '', !(lead || h0 === 0 || h0 >= 13));
  }

  re = /\b(quarter|half|\d{1,2})\s+(to|past)\s+(\d{1,2})\b(?!\s*[:.]\d)(?:\s*([ap])\.?m\b)?/g;
  while ((m = re.exec(t))) {
    let n = m[1] === 'quarter' ? 15 : m[1] === 'half' ? 30 : +m[1];
    let hh = +m[3];
    if (m[2] === 'to') {
      hh -= 1;
      n = 60 - n;
      if (m[1] === 'half') n = 30;
    }
    if (hh < 0) hh = 23;
    if (m[4]) put(m.index, hh === 0 ? 12 : hh, n, m[4]);
    else put(m.index, hh === 0 ? 12 : hh, n, '', true);
  }

  re = /\b(\d{1,2})\s*o'?clock\b/g;
  while ((m = re.exec(t))) put(m.index, +m[1], 0, '', true);

  re = /\b(?:at|by|@)\s*(\d{1,2})\b(?!\s*[:.]?\d|\s*[ap]\.?m\b|\s*(?:o'?clock|to|past)\b)/g;
  while ((m = re.exec(t))) {
    const h1 = +m[1];
    if (h1 >= 1 && h1 <= 12) put(m.index, h1, 0, '', true);
  }

  re = /\b(noon|midday|midnight)\b/g;
  while ((m = re.exec(t))) found.push({ time: m[1] === 'midnight' ? '00:00' : '12:00', ambiguous: false, at: m.index });

  found.sort((x, y) => x.at - y.at);
  return found.filter((f, i) => !i || f.at !== found[i - 1].at);
}

/** Every time the AI wrote in its own sentence. A time without am/pm counts as both am and pm. */
export function replyTimes(reply: string): string[] {
  const out: string[] = [];
  for (const f of findTimes(reply)) {
    out.push(f.time);
    if (f.ambiguous) out.push(pad2((+f.time.slice(0, 2) + 12) % 24) + f.time.slice(2));
  }
  const t = String(reply || '').toLowerCase();
  const re = /\b(\d{1,2}):([0-5]\d)\b(?!\s*[ap]\.?m)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    out.push(`${pad2(+m[1] % 24)}:${m[2]}`);
    if (+m[1] >= 1 && +m[1] <= 12) out.push(`${pad2((+m[1] + 12) % 24)}:${m[2]}`);
  }
  return out;
}

/** True when every card's time appears in the AI's sentence (or the sentence names no time). */
export function timesMatch(reply: string, cards: { time?: string | null }[]): boolean {
  const rt = replyTimes(reply);
  return cards.every((c) => !c.time || !rt.length || rt.includes(c.time));
}

export type When = { due: string | null; time: string; ambiguous: boolean };

/** The day and time a sentence asks for, counted from `today` (a 4 AM day key). */
export function parseWhen(text: string, today: string): When {
  const t = ' ' + String(text || '').toLowerCase().replace(/[.,!?]/g, ' ') + ' ';
  const out: When = { due: null, time: '', ambiguous: false };
  const ft = findTimes(text)[0];
  if (ft) {
    out.time = ft.time;
    out.ambiguous = ft.ambiguous;
  }
  let m: RegExpMatchArray | null;
  if (/\bday after tomorrow\b/.test(t)) out.due = shiftKey(today, 2);
  else if (/\b(tomorrow|tmrw|tomo)\b/.test(t)) out.due = shiftKey(today, 1);
  else if ((m = t.match(/\bin (\d+|a|an|one|two|three|four|five|six|seven) (day|week|month)s?\b/))) {
    const n = NUM[m[1]] || +m[1];
    out.due = shiftKey(today, m[2] === 'day' ? n : m[2] === 'week' ? 7 * n : 30 * n);
  } else if ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/))) {
    const y = keyToDate(today).getFullYear();
    let cand = `${y}-${pad2(MONTHS.indexOf(m[2]) + 1)}-${pad2(+m[1])}`;
    if (cand < today) cand = `${y + 1}${cand.slice(4)}`;
    out.due = cand;
  } else if (/\bnext week\b/.test(t)) {
    out.due = shiftKey(today, (8 - weekday(today)) % 7 || 7);
  } else if (/\b(this weekend|weekend)\b/.test(t)) {
    const ds = weekday(today);
    out.due = shiftKey(today, ds === 6 ? 0 : (6 - ds + 7) % 7);
  } else if (/\bnext month\b/.test(t)) {
    // Checked before weekdays: Daily Log read "next month" as "next Monday".
    const d = keyToDate(today);
    out.due = dateToKey(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12));
  } else if (/\b(this month|end of (the )?month)\b/.test(t)) out.due = dueFor('month', today);
  else if ((m = t.match(/\b(?:on|this|next|coming|by|before) (sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/))) {
    const diff = (WD.indexOf(m[1]) - weekday(today) + 7) % 7;
    out.due = shiftKey(today, diff || 7);
  } else if (/\bthis week\b/.test(t)) out.due = dueFor('week', today);
  else if (/\b(today|tonight|this (morning|afternoon|evening)|later)\b/.test(t)) out.due = today;
  return out;
}

// Fields where a bare hour means pm ("bed at 11" is 23:00).
const BARE_PM: Record<string, (h: number) => number> = {
  bed: (h) => (h >= 1 && h <= 11 ? h + 12 : h === 12 ? 0 : h),
  dinner: (h) => (h >= 1 && h <= 11 ? h + 12 : h),
  lunch: (h) => (h >= 1 && h <= 4 ? h + 12 : h),
};

export type ClockField = 'bed' | 'dinner' | 'lunch' | 'wake' | 'breakfast' | '';

/**
 * One typed time ("6:45 am", "6.45pm", "06:45", "18:30", "11") to 'HH:MM', or null if it isn't a time.
 * Without am/pm the field decides: bed and dinner are evening, lunch 1 to 4 is afternoon.
 */
export function clock(v: unknown, field: ClockField = ''): string | null {
  const m = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?$/i.exec(String(v == null ? '' : v).trim());
  if (!m) return null;
  let h = +m[1];
  const mi = m[2] == null ? 0 : +m[2];
  const ap = m[3] ? m[3].toLowerCase() : '';
  if (mi > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ap === 'p' ? 12 : 0);
  } else {
    if (h > 23) return null;
    const fix = field ? BARE_PM[field] : undefined;
    if (!(/^0\d/.test(m[1]) || h >= 13 || h === 0) && fix) h = fix(h);
  }
  return `${pad2(h)}:${pad2(mi)}`;
}

export function isHHMM(v: unknown): v is string {
  return typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v.trim());
}

function hmMin(v: string): number {
  const p = v.split(':');
  return +p[0] * 60 + +p[1];
}

/** A bare "8:15" for an existing entry: take the am or pm reading closest to the time it has now. */
export function timeNear(raw: string, old?: string | null): string | null {
  const s = String(raw).trim();
  if (/[ap]\.?\s*m/i.test(s) || /^0\d/.test(s)) return clock(s);
  const c = clock(s);
  if (!c) return null;
  const h = +c.slice(0, 2);
  if (h === 0 || h >= 13) return c;
  const a = pad2(h % 12) + c.slice(2);
  const b = pad2((h % 12) + 12) + c.slice(2);
  if (!isHHMM(old)) return c;
  return Math.abs(hmMin(a) - hmMin(old)) <= Math.abs(hmMin(b) - hmMin(old)) ? a : b;
}

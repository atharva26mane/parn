// Water plan v1: what the Home plan card, the timeline card, the strip and the plan sheet show,
// as plain data (the screens draw it in Phase 4).
// Ports from old index.html (~9320-9448): strip, chip, cardHtml, tlHtml, part, planHtml.
import { fmtMl, hm, inText, r10, sipText, cap } from './util';
import { inForget, type Zones } from './diary';
import type { Live, WpPlan, WpSlot } from './build';
import { label, statusText, why, type WpToday } from './today';

export interface StripMark {
  /** left in % (2 decimals as a string, like the old toFixed(2)) */
  x: string;
}
export interface StripModel {
  from: number;
  to: number;
  /** quiet (meals), busy blocks and forgetting zones: [left %, width %] */
  quiet: [string, string][];
  busy: [string, string][];
  forget: [string, string][];
  /** tick classes: nx (next), dn (done), ms (missed), sk (skipped), '' (to come); big = special drink */
  ticks: { x: string; cls: 'nx' | 'dn' | 'ms' | 'sk' | ''; big: boolean }[];
  now: string | null;
  meals: { x: string; name: string }[];
  ends: [string, string];
}

/** The day strip (old strip()). */
export function stripModel(T: WpToday, Z: Zones): StripModel {
  const p = T.p;
  const a = p.wake;
  const b = Math.max(p.end, p.slots.length ? p.slots[p.slots.length - 1].at : p.end);
  const span = Math.max(60, b - a);
  const x = (m: number): string => Math.max(0, Math.min(100, ((m - a) / span) * 100)).toFixed(2);
  const w = (f: number, t: number): [string, string] => [x(f), (+x(t) - +x(f)).toFixed(2)];
  const nx = T.L.due || T.L.next;
  return {
    from: a,
    to: b,
    quiet: p.quiet.map((q) => w(q.from, q.to)),
    busy: p.blocks.filter((q) => q.busy).map((q) => w(q.from, q.to)),
    forget: Z.forget.map((q) => w(q.from, q.to)),
    ticks: p.slots.map((s) => ({
      x: x(s.at),
      cls: s === nx ? 'nx' : s.done ? 'dn' : s.at <= T.now ? 'ms' : s.skip ? 'sk' : '',
      big: s.kind !== 'sip',
    })),
    now: T.now >= a && T.now <= b ? x(T.now) : null,
    meals: p.meals.map((m) => ({ x: x(m.at as number), name: m.name })),
    ends: [hm(a), hm(b)],
  };
}

/** The status chip: warn (behind), good (done/ahead), ok. Null when there is no text or before wake. */
export function chipModel(L: Live): { cls: 'warn' | 'good' | 'ok'; text: string } | null {
  const c = L.status === 'behind' ? 'warn' : L.status === 'done' || L.status === 'ahead' ? 'good' : 'ok';
  const t = statusText(L);
  return t && L.status !== 'before' ? { cls: c, text: t } : null;
}

export interface CardModel {
  title: string;
  sub: string;
  /** "Drank it" button amount (solid when due now), null = no button */
  log: { ml: number; solid: boolean } | null;
  /** The drop icon pulses while a drink is due. */
  live: boolean;
  /** "Set up" button (plan off). */
  setup: boolean;
}

/** Home water plan card (old cardHtml). `T` is null when the plan is off. */
export function cardModel(T: WpToday | null): CardModel {
  if (!T) {
    return {
      title: 'When should I drink, and how much?',
      sub: 'Make a plan from your wake, meal and sleep times',
      log: null,
      live: false,
      setup: true,
    };
  }
  const L = T.L;
  const s = L.due || L.next;
  if (L.status === 'done')
    return { title: 'Goal reached', sub: 'Sip only when you feel thirsty', log: null, live: !!L.due, setup: false };
  if (L.status === 'over' || !s)
    return {
      title: 'Drinking time is over for today',
      sub: L.remaining ? fmtMl(L.remaining) + ' ml left. Sip if you are thirsty, no need to force it' : 'Sleep well',
      log: null,
      live: !!L.due,
      setup: false,
    };
  const amt = s.amt as number;
  if (L.due)
    return {
      title: 'Drink ' + amt + ' ml now',
      sub: cap(sipText(amt)) + ', due at ' + hm(s.at),
      log: { ml: amt, solid: true },
      live: true,
      setup: false,
    };
  return {
    title: 'Next: ' + amt + ' ml at ' + hm(s.at),
    sub: cap(sipText(amt)) + ', ' + inText(s.at - T.now),
    log: { ml: amt, solid: false },
    live: false,
    setup: false,
  };
}

export interface TlModel {
  chip: ReturnType<typeof chipModel>;
  /** next 3 drinks */
  up: { time: string; ml: number; sip: string; next: boolean; when: string }[];
  /** "1,200 of 2,500 ml" */
  foot: string;
}

/** Home water timeline card (old tlHtml, without the strip). */
export function tlModel(T: WpToday): TlModel {
  const L = T.L;
  const p = T.p;
  const nx = L.due || L.next;
  const up = p.slots.filter((x) => !x.done && !x.skip && (x === nx || x.at > T.now)).slice(0, 3);
  return {
    chip: chipModel(L),
    up: up.map((x) => ({
      time: hm(x.at),
      ml: x.amt as number,
      sip: sipText(x.amt as number),
      next: x === nx,
      when: x === nx ? (L.due ? 'Now' : inText(x.at - T.now)) : '',
    })),
    foot: fmtMl(T.drunk) + ' of ' + fmtMl(p.goal) + ' ml',
  };
}

/** Morning (before 12), Afternoon (before 17), Evening (before 21), else Night; anything past midnight is Night. */
export function part(m: number): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  const h = (m % 1440) / 60;
  return h < 12 && m < 1440 ? 'Morning' : h < 17 && m < 1440 ? 'Afternoon' : h < 21 && m < 1440 ? 'Evening' : 'Night';
}

export type PlanRow =
  | { type: 'meal'; at: number; head: string | null; past: boolean; name: string; sub: string }
  | { type: 'act'; at: number; head: string | null; past: boolean; name: string; busy: boolean; sub: string }
  | {
      type: 'drink';
      at: number;
      head: string | null;
      past: boolean;
      next: boolean;
      done: boolean;
      key: boolean;
      /** "250 ml" or "Sip if thirsty" */
      title: string;
      sub: string;
      /** Done / Now / Next / Missed / Optional / '' */
      state: string;
    };

export interface PlanSheet {
  total: string;
  chip: ReturnType<typeof chipModel>;
  /** "About 120 ml every 20 min, from 06:45 to 22:00. Only sips from 30 min before to 30 min after each meal." */
  para: string;
  next:
    | { kind: 'done'; big: string; text: string }
    | { kind: 'over'; big: string; text: string }
    | { kind: 'drink'; due: boolean; k: string; ml: number; sip: string; why: string };
  warn: string | null;
  urine: { last: string; note: string };
  zone: string | null;
  tips: string[];
  rows: PlanRow[];
  pastN: number;
}

/** The plan sheet (old planHtml) as data. */
export function planSheet(T: WpToday, Z: Zones): PlanSheet {
  const L = T.L;
  const p = T.p;
  const s = L.due || L.next;
  const reg = p.slots.filter((x) => x.kind === 'sip')[0];
  const para =
    (reg ? 'About ' + r10(reg.base) + ' ml every ' + p.gap + ' min' : 'A drink every ' + p.gap + ' min') +
    ', from ' +
    hm(p.slots.length ? p.slots[0].at : p.wake) +
    ' to ' +
    hm(p.slots.length ? p.slots[p.slots.length - 1].at : p.end) +
    '. Only sips from 30 min before to 30 min after each meal.';
  let next: PlanSheet['next'];
  let warn: string | null = null;
  if (L.status === 'done')
    next = { kind: 'done', big: 'Goal reached', text: 'Well done. Sip only when you feel thirsty.' };
  else if (L.status === 'over' || !s)
    next = {
      kind: 'over',
      big: 'Done for today',
      text: L.remaining
        ? fmtMl(L.remaining) + ' ml was left. Do not force it before sleep. Tomorrow starts at ' + hm(p.wake + 15) + '.'
        : 'Sleep well.',
    };
  else {
    next = {
      kind: 'drink',
      due: !!L.due,
      k: L.due ? 'Now' : 'Next, ' + inText(s.at - T.now),
      ml: s.amt as number,
      sip: sipText(s.amt as number) + ' at ' + hm(s.at),
      why: why(s, p),
    };
    if (L.status === 'behind' && L.left > 0)
      warn =
        'Even with catching up, about ' +
        fmtMl(L.left) +
        ' ml may be left today. Do not gulp it all at once. Bigger drinks below are spread out on purpose.';
    else if (L.status === 'behind')
      warn = 'You are a bit behind. The next drinks are a little bigger to catch up slowly.';
  }
  const u = L.urine;
  const ut = u ? (u.s === 'dark' ? 'Dark' : u.s === 'clear' ? 'Clear' : 'Pale yellow') + ' at ' + hm(u.at) : '';
  const urine = {
    last: ut ? 'Last: ' + ut : 'Check it now and then',
    note:
      u && !u.old && u.s === 'dark'
        ? 'Your plan moved more water into the next hour. Check again later.'
        : u && !u.old && u.s === 'clear'
          ? 'Well hydrated. If it stays clear all day, you can drink a little less.'
          : 'Pale yellow is the aim. Dark means drink a bit more soon.',
  };
  let zone: string | null = null;
  const tips: string[] = [];
  if (Z.forget.length)
    zone =
      'Your forgetting ' +
      (Z.forget.length > 1 ? 'times' : 'time') +
      ': ' +
      Z.forget
        .map((f) => hm(f.from) + ' to ' + hm(f.to) + ' (missed on ' + f.miss + ' of ' + f.of + ' days)')
        .join(', ') +
      '. Reminders here are firmer, with a second nudge. In hours you never miss, they stay quiet.';
  else if (!Z.off && Z.days < 5)
    tips.push(
      'After 5 days of logging, the plan learns the hours you usually forget water and reminds you harder there.',
    );
  if (p.gut)
    tips.push('For your gut: warm water after waking, steady sips through the day, and a full glass with fibre.');
  if (p.acts.some((a) => a.type !== 'busy'))
    tips.push('On workout days you may need more than your goal. Drink when thirsty.');

  type Raw = { at: number; s?: WpSlot; m?: (typeof p.meals)[number]; a?: (typeof p.acts)[number] };
  const raw: Raw[] = [];
  p.slots.forEach((x) => raw.push({ at: x.at, s: x }));
  p.meals.forEach((m) => raw.push({ at: m.at as number, m }));
  p.acts.forEach((a) => raw.push({ at: a.at, a }));
  raw.sort((a, b) => a.at - b.at || (a.s ? 1 : 0) - (b.s ? 1 : 0));
  const nx = L.due || L.next;
  let pastN = 0;
  let lastPart = '';
  const rows: PlanRow[] = raw.map((r) => {
    const past = r.s ? !!r.s.past && r.s !== nx : r.at < T.now - 30;
    if (past) pastN++;
    const pt = part(r.at);
    const head = pt !== lastPart ? pt : null;
    lastPart = pt;
    if (r.m)
      return {
        type: 'meal',
        at: r.at,
        head,
        past,
        name: r.m.name,
        sub:
          (r.m.src === 'logged' ? 'Logged' : 'Your usual time') +
          '. Only sips ' +
          hm(r.at - 30) +
          ' to ' +
          hm(r.at + 30),
      };
    if (r.a)
      return {
        type: 'act',
        at: r.at,
        head,
        past,
        name: r.a.label,
        busy: r.a.type === 'busy',
        sub: r.a.dur + ' min' + (r.a.type === 'busy' ? ', no drinks during it' : ', sips during it'),
      };
    const sl = r.s as WpSlot;
    const isNx = sl === nx;
    const ml = sl.done || past ? r10(sl.base) : (sl.amt as number);
    const state = sl.done ? 'Done' : isNx ? (L.due ? 'Now' : 'Next') : past ? 'Missed' : sl.skip ? 'Optional' : '';
    const lab = label(sl);
    const sub =
      (sl.kind === 'sip' ? sipText(ml) : lab + ', ' + sipText(ml)) +
      (!past && !sl.done && inForget(Z, sl.at) ? '. Usual miss time' : '');
    return {
      type: 'drink',
      at: r.at,
      head,
      past,
      next: isNx,
      done: !!sl.done,
      key: sl.kind !== 'sip',
      title: sl.skip && !past && !sl.done ? 'Sip if thirsty' : ml + ' ml',
      sub,
      state,
    };
  });
  return {
    total: fmtMl(T.drunk) + ' of ' + fmtMl(p.goal) + ' ml',
    chip: chipModel(L),
    para,
    next,
    warn,
    urine,
    zone,
    tips,
    rows,
    pastN,
  };
}

/** "Show N earlier" / "Hide earlier" */
export function earlierLabel(pastN: number, showPast: boolean): string {
  return showPast ? 'Hide earlier' : 'Show ' + pastN + ' earlier';
}

export const PLAN_FINE_PRINT =
  'A glass here means about 250 ml. This is general guidance, not medical advice. If a doctor gave you a fluid limit, follow that.';

export type { WpPlan };

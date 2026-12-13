// Badges: First Log, 7-Day Streak, Comeback. Ports `IDS`, `NAMES`, `HINT`, `clean`, `merge`, `compute`, `reconcile`,
// `celebrate`'s toast and `html`'s texts of the p5-rewards block (index.html ~10506-10590).
// SETTINGS.badges = {first:{on}, streak7:{on}, comeback:{on, n}}; a copy (shadow) lives in localStorage
// KEYS.badges only. Earliest date wins, comeback n only goes up.
import type { AllData } from '../storage/types';
import { getTodayKey, shiftDateKey } from '../time/day';
import { dayEntries, isKey, niceDay } from '../history/days';
import { getWaterTotal, type WaterTotalFn } from '../history/water';

export type BadgeId = 'first' | 'streak7' | 'comeback';
export const BADGE_IDS: readonly BadgeId[] = ['first', 'streak7', 'comeback'];
export const BADGE_NAMES: Record<BadgeId, string> = {
  first: 'First Log',
  streak7: '7-Day Streak',
  comeback: 'Comeback',
};
export const BADGE_HINT: Record<BadgeId, string> = {
  first: 'Log anything',
  streak7: '7 goal days in a row',
  comeback: 'Log after 3 quiet days',
};

export interface Badge {
  on: string;
  n?: number;
}
export type Badges = Partial<Record<BadgeId, Badge>>;

/** Only well-formed entries, always in the same key order. */
export function cleanBadges(b: unknown): Badges {
  const out: Badges = {};
  if (!b || typeof b !== 'object') return out;
  const o = b as Record<string, unknown>;
  BADGE_IDS.forEach((id) => {
    const x = o[id] as { on?: unknown; n?: unknown } | null | undefined;
    if (!x || typeof x !== 'object' || !isKey(x.on)) return;
    out[id] = { on: x.on };
    if (id === 'comeback') (out[id] as Badge).n = Math.max(1, Math.floor(+(x.n as number)) || 1);
  });
  return out;
}

/** Earliest date wins, comeback n only goes up. */
export function mergeBadges(a: Badges, b: Badges): Badges {
  const out: Badges = {};
  BADGE_IDS.forEach((id) => {
    const x = a[id];
    const y = b[id];
    if (!x && !y) return;
    const pick = (!x ? y : !y ? x : y.on < x.on ? y : x) as Badge;
    out[id] = { on: pick.on };
    if (id === 'comeback') (out[id] as Badge).n = Math.max((x && x.n) || 0, (y && y.n) || 0, 1);
  });
  return out;
}

/** What the logs say right now. `last` = the day of the newest comeback. Walks at most 4000 days. */
export function computeBadges(
  data: AllData,
  now: Date,
  target: number,
  waterTotal: WaterTotalFn = getWaterTotal,
): { b: Badges; last: string } {
  const out: Badges = {};
  const today = getTodayKey(now);
  let last = '';
  const ks = Object.keys(data || {})
    .filter((k) => isKey(k) && dayEntries(data, k).length)
    .sort();
  if (!ks.length) return { b: out, last };
  out.first = { on: ks[0] };
  let k = ks[0];
  let run = 0;
  let gap = 0;
  let seen = false;
  let cb = 0;
  let guard = 0;
  while (k <= today && guard++ < 4000) {
    const es = dayEntries(data, k);
    if (es.length) {
      if (seen && gap >= 3) {
        cb++;
        last = k;
        if (!out.comeback) out.comeback = { on: k };
      }
      seen = true;
      gap = 0;
    } else gap++;
    if (waterTotal(es) >= target) {
      run++;
      if (run === 7 && !out.streak7) out.streak7 = { on: k };
    } else run = 0;
    k = shiftDateKey(k, 1);
  }
  if (out.comeback) out.comeback.n = cb;
  return { b: out, last };
}

export interface Reconcile {
  merged: Badges;
  /** SETTINGS.badges changed: save settings */
  save: boolean;
  /** the shadow copy differs: write it */
  writeShadow: boolean;
  /** earned today: celebrate these (forest + toast) */
  celebrate: BadgeId[];
  toast: string | null;
}

/** Writes only when something really changed, so a plain redraw never saves (no sync loop). */
export function reconcileBadges(
  settingsBadges: unknown,
  shadow: unknown,
  data: AllData,
  now: Date,
  target: number,
  waterTotal?: WaterTotalFn,
): Reconcile {
  const cur = cleanBadges(settingsBadges);
  const sh = cleanBadges(shadow);
  const c = computeBadges(data, now, target, waterTotal);
  const today = getTodayKey(now);
  const merged = mergeBadges(mergeBadges(cur, sh), cleanBadges(c.b));
  const after = JSON.stringify(merged);
  const save = JSON.stringify(cur) !== after;
  let cel: BadgeId[] = [];
  if (save) {
    // celebrate only what was earned today; older days are saved quietly
    cel = BADGE_IDS.filter((id) => {
      const m = merged[id];
      if (!m) return false;
      const was = cur[id];
      if (!was) return m.on === today;
      return id === 'comeback' && (m.n as number) > (was.n as number) && c.last === today;
    });
  }
  return {
    merged,
    save,
    writeShadow: JSON.stringify(sh) !== after,
    celebrate: cel,
    toast: cel.length ? 'Badge earned: ' + cel.map((i) => BADGE_NAMES[i]).join(', ') : null,
  };
}

/** Parse the shadow string from localStorage; bad JSON gives {}. */
export function readShadow(raw: string | null): Badges {
  try {
    return cleanBadges(JSON.parse(raw || '{}'));
  } catch {
    return {};
  }
}

export interface BadgeItem {
  id: BadgeId;
  name: string;
  earned: boolean;
  /** "Earned Tue 10 Mar[, N times]" or the hint */
  sub: string;
  /** aria label "Name: ..." */
  label: string;
}
export function badgeList(settingsBadges: unknown): BadgeItem[] {
  const b = cleanBadges(settingsBadges);
  return BADGE_IDS.map((id) => {
    const x = b[id];
    const d = x
      ? 'Earned ' + niceDay(x.on) + (id === 'comeback' && (x.n as number) > 1 ? ', ' + x.n + ' times' : '')
      : 'Not yet';
    return {
      id,
      name: BADGE_NAMES[id],
      earned: !!x,
      sub: x ? d : BADGE_HINT[id],
      label: BADGE_NAMES[id] + ': ' + (x ? d : BADGE_HINT[id]),
    };
  });
}

// Small number/time helpers shared by the Home, forest and morning ports. Each old block had its own copy;
// these are the round-2 / forest versions (old index.html ~9666-9671, ~9887-9893).

/** 2500 -> "2,500" (old `fmt`). */
export function fmtNum(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "HH:MM" -> minutes since midnight, null when the hour is not a number (round-2 `toMin`). No 4 AM shift. */
export function clockMin(t: string | null | undefined): number | null {
  const p = String(t || '').split(':');
  const h = parseInt(p[0], 10);
  const m = parseInt(p[1], 10);
  return isNaN(h) ? null : h * 60 + (isNaN(m) ? 0 : m);
}

/** "HH:MM" -> day minutes (00:00-03:59 -> 1440+), null when not a time (forest/round-2 `dayMin`). */
export function dayMin(t: string | null | undefined): number | null {
  const m = clockMin(t);
  return m === null ? null : m < 240 ? m + 1440 : m;
}

/** Day minutes "now" (00:00-03:59 -> 1440+), whole minutes. */
export function nowDayMin(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < 240 ? m + 1440 : m;
}

/** Minutes -> "HH:MM" (wraps around the day) (old `hm`). */
export function hm(m: number): string {
  const v = ((Math.round(m) % 1440) + 1440) % 1440;
  return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
}

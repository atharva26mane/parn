// The weather sky, from Daily Log Next (src/lib/settings/settings.ts wx*, src/features/settings/effects.ts): Settings,
// Advanced, "Weather sky" gets the phone's rough location once, asks Open-Meteo for the weather there, and the past-day
// page shows it (rain, drizzle, snow, fog, a storm flash, a cloudier sky). Pure rules only; the phone parts are in
// ./store.ts. The location is rounded to 2 decimals (about 1 km), as in DLN's request, before it is kept or sent.

export type WxKind = 'clear' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';
export const WX_KINDS: readonly WxKind[] = ['clear', 'cloud', 'fog', 'drizzle', 'rain', 'snow', 'storm'];

/** Open-Meteo weather code to sky kind (DLN wxKind). */
export function wxKind(c: number): WxKind {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2 || c === 3) return 'cloud';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'clear';
}

/** What is kept on the phone (DLN daily_log_wx_v1): the rounded place, the weather code, the temperature, when. */
export type WxCache = { lat: number; lon: number; code: number; temp: number; t: number };

/** A reading older than 30 minutes is asked for again (DLN WX_STALE_MS). */
export const WX_STALE_MS = 30 * 60 * 1000;
/** While a screen that shows it is open, it is checked every 10 minutes (DLN WX_REFRESH_MS). */
export const WX_REFRESH_MS = 10 * 60 * 1000;
/** The first check waits 1.5 s after the screen opens (DLN WX_FIRST_MS). */
export const WX_FIRST_MS = 1500;
/** DLN WX_GEO_OPTIONS: give up on the location after 12 s; a location up to an hour old is fine. */
export const WX_GEO_TIMEOUT_MS = 12000;
export const WX_GEO_MAX_AGE_MS = 3600000;
/** Open-Meteo gets 10 s to answer. */
export const WX_FETCH_TIMEOUT_MS = 10000;

/** Rounds a coordinate to 2 decimals (DLN sends lat.toFixed(2)); only this rounded place is kept or sent. */
export const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Open-Meteo's current weather for the rounded place (no key, no account). */
export function wxUrl(lat: number, lon: number): string {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=weather_code,temperature_2m`;
}

/** The cache entry from an Open-Meteo answer; null when it has no usable `current`. */
export function wxFromApi(lat: number, lon: number, json: unknown, nowMs: number): WxCache | null {
  const c = (json as { current?: { weather_code?: unknown; temperature_2m?: unknown } } | null)?.current;
  if (!c) return null;
  const code = Number(c.weather_code);
  const temp = Number(c.temperature_2m);
  if (!Number.isFinite(code) || !Number.isFinite(temp)) return null;
  return { lat: round2(lat), lon: round2(lon), code, temp, t: nowMs };
}

export function wxStale(w: WxCache, nowMs: number): boolean {
  return nowMs - w.t > WX_STALE_MS;
}

/** Reads a stored cache back; null when it is missing or broken. */
export function parseWx(raw: string | null | undefined): WxCache | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<WxCache>;
    const ok = ['lat', 'lon', 'code', 'temp', 't'].every((k) => typeof o[k as keyof WxCache] === 'number' && Number.isFinite(o[k as keyof WxCache]));
    return ok ? (o as WxCache) : null;
  } catch {
    return null;
  }
}

/**
 * The Settings row value (DLN wxLabel): "21° · cloud" with a reading, "On" without one yet, or "Off".
 * Returned as parts so the words can be translated: { kind: 'off' | 'on' } or { kind: 'temp', temp, sky }.
 */
export function wxLabelParts(on: boolean, w: WxCache | null): { kind: 'off' } | { kind: 'on' } | { kind: 'temp'; temp: number; sky: WxKind } {
  if (!on) return { kind: 'off' };
  if (!w) return { kind: 'on' };
  return { kind: 'temp', temp: Math.round(w.temp), sky: wxKind(w.code) };
}

/** The sky kind shown now: only while the switch is on and a reading exists (DLN applyWx). */
export function shownKind(on: boolean, w: WxCache | null): WxKind | null {
  return on && w ? wxKind(w.code) : null;
}

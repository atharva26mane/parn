// The weather sky on the phone (DLN src/features/settings/effects.ts readWx, refreshWx, setWx): the switch and the last
// reading are local settings for this user (never synced; removed with the account), the location comes from
// expo-location (rough location only, asked when the switch is turned on), the weather from Open-Meteo.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { getDb } from '../db';
import { getSetting, setSetting } from '../db/profile';
import { parseWx, round2, WX_FETCH_TIMEOUT_MS, WX_FIRST_MS, WX_GEO_MAX_AGE_MS, WX_GEO_TIMEOUT_MS, WX_REFRESH_MS, wxFromApi, wxStale, wxUrl, type WxCache } from './wx';

const onKey = (userId: string) => `weather.on:${userId}`;
const cacheKey = (userId: string) => `weather.cache:${userId}`;

/** The phone's location, rough only. */
export type Geo = {
  /** The phone can share a location at all (location services on, not the website). */
  available(): Promise<boolean>;
  /** Asks for rough location (Android's question the first time). True when allowed. */
  ask(): Promise<boolean>;
  /** The rough position, or null when none came in time. */
  position(): Promise<{ lat: number; lon: number } | null>;
};

type LocationApi = typeof import('expo-location');

function loadLocation(): LocationApi | null {
  if (Platform.OS === 'web') return null;
  try {
    // Loaded only when the weather sky is used, so nothing about location runs while it is off.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-location') as LocationApi;
  } catch {
    return null;
  }
}

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((res) => setTimeout(() => res(null), ms))]);

const phoneGeo: Geo = {
  async available() {
    const L = loadLocation();
    if (!L) return false;
    try {
      return await L.hasServicesEnabledAsync();
    } catch {
      return false;
    }
  },
  async ask() {
    const L = loadLocation();
    if (!L) return false;
    try {
      // Android shows the rough-location question: Parn's manifest has no precise location (app.config.ts).
      return (await L.requestForegroundPermissionsAsync()).granted;
    } catch {
      return false;
    }
  },
  async position() {
    const L = loadLocation();
    if (!L) return null;
    try {
      const last = await L.getLastKnownPositionAsync({ maxAge: WX_GEO_MAX_AGE_MS });
      const pos = last ?? (await withTimeout(L.getCurrentPositionAsync({ accuracy: L.Accuracy.Lowest }), WX_GEO_TIMEOUT_MS));
      return pos ? { lat: round2(pos.coords.latitude), lon: round2(pos.coords.longitude) } : null;
    } catch {
      return null;
    }
  },
};

type Deps = { geo: Geo; fetch: (url: string) => Promise<unknown>; now: () => number };

async function fetchJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WX_FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) return null;
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

let deps: Deps = { geo: phoneGeo, fetch: fetchJson, now: () => Date.now() };

/** Tests only: swap the location, the network and the clock. */
export function setWeatherDepsForTests(d: Partial<Deps> | null): void {
  deps = d ? { ...deps, ...d } : { geo: phoneGeo, fetch: fetchJson, now: () => Date.now() };
}

// ---------- state ----------

export type WxState = { userId: string; on: boolean; wx: WxCache | null; loaded: boolean };
const EMPTY: WxState = { userId: '', on: false, wx: null, loaded: false };
let state: WxState = EMPTY;
const subs = new Set<() => void>();
function set(next: WxState): void {
  state = next;
  subs.forEach((f) => f());
}

/** Reads the switch and the last reading for this user (once; later calls return what is held). */
export async function loadWeather(userId: string): Promise<WxState> {
  if (state.loaded && state.userId === userId) return state;
  const db = await getDb();
  const [on, raw] = await Promise.all([getSetting(db, onKey(userId)), getSetting(db, cacheKey(userId))]);
  set({ userId, on: on === 'on', wx: parseWx(raw), loaded: true });
  return state;
}

async function fetchWx(userId: string, lat: number, lon: number): Promise<WxCache | null> {
  try {
    const o = wxFromApi(lat, lon, await deps.fetch(wxUrl(lat, lon)), deps.now());
    if (!o) return null;
    await setSetting(await getDb(), cacheKey(userId), JSON.stringify(o));
    if (state.userId === userId) set({ ...state, wx: o });
    return o;
  } catch {
    return null;
  }
}

let refreshing = false;
/**
 * DLN refreshWx: while the switch is on and a reading exists, a reading older than 30 minutes is asked for again from
 * the same rounded place. The location itself is only read when the switch is turned on.
 */
export async function refreshWeather(userId: string): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  try {
    const s = await loadWeather(userId);
    if (!s.on || !s.wx || !wxStale(s.wx, deps.now())) return;
    await fetchWx(userId, s.wx.lat, s.wx.lon);
  } finally {
    refreshing = false;
  }
}

/** What turning the switch did, for the toast: DLN WX_TOASTS (noGeo, denied, failed) or done. */
export type WxTurnResult = 'on' | 'off' | 'noGeo' | 'denied' | 'failed';

/** DLN setWx. On: asks for rough location, reads it once and gets the weather. Off: the sky goes back to normal. */
export async function setWeatherOn(userId: string, next: boolean): Promise<WxTurnResult> {
  await loadWeather(userId);
  const db = await getDb();
  const save = async (on: boolean) => {
    await setSetting(db, onKey(userId), on ? 'on' : 'off');
    set({ ...state, on });
  };
  if (!next) {
    await save(false);
    return 'off';
  }
  if (!(await deps.geo.available())) return 'noGeo';
  if (!(await deps.geo.ask())) return 'denied';
  await save(true);
  const pos = await deps.geo.position();
  if (!pos) {
    // No location came (DLN's geolocation error): the switch goes back off.
    await save(false);
    return 'failed';
  }
  return (await fetchWx(userId, pos.lat, pos.lon)) ? 'on' : 'failed';
}

/** Tests only. */
export function resetWeatherForTests(): void {
  state = EMPTY;
  refreshing = false;
  subs.clear();
}

/**
 * The switch and the reading for Settings and the past-day page. While a screen that uses it is open, it refreshes
 * as DLN's settings effects do: 1.5 s after opening, every 10 minutes, and when the app comes back to the front.
 */
export function useWeather(userId: string): WxState {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
  useEffect(() => {
    void loadWeather(userId).catch(() => undefined);
    const run = () => void refreshWeather(userId).catch(() => undefined);
    const first = setTimeout(run, WX_FIRST_MS);
    const every = setInterval(run, WX_REFRESH_MS);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') run(); });
    return () => { clearTimeout(first); clearInterval(every); sub.remove(); };
  }, [userId]);
  return s.userId === userId ? s : { ...EMPTY, userId };
}

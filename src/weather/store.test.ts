import { getSetting } from '../db/profile';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { loadWeather, refreshWeather, resetWeatherForTests, setWeatherDepsForTests, setWeatherOn, type Geo } from './store';
import { WX_STALE_MS } from './wx';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const geo = (o: Partial<Geo> = {}): Geo => ({ available: async () => true, ask: async () => true, position: async () => ({ lat: 18.52, lon: 73.86 }), ...o });
let now = 1_000_000;
const fetchOk = jest.fn(async (_url: string) => ({ current: { weather_code: 61, temperature_2m: 24.4 } }));

beforeEach(async () => {
  mockDb = await createTestDb();
  resetWeatherForTests();
  now = 1_000_000;
  fetchOk.mockClear();
  setWeatherDepsForTests({ geo: geo(), fetch: fetchOk, now: () => now });
});
afterAll(() => setWeatherDepsForTests(null));

describe('weather sky on the phone', () => {
  it('is off by default (as in Daily Log Next)', async () => {
    expect(await loadWeather('u')).toMatchObject({ on: false, wx: null, loaded: true });
  });

  it('turning it on asks for location once, keeps the rounded place and the reading for this user', async () => {
    expect(await setWeatherOn('u', true)).toBe('on');
    expect(fetchOk).toHaveBeenCalledWith('https://api.open-meteo.com/v1/forecast?latitude=18.52&longitude=73.86&current=weather_code,temperature_2m');
    expect(await getSetting(mockDb, 'weather.on:u')).toBe('on');
    expect(JSON.parse((await getSetting(mockDb, 'weather.cache:u')) ?? '')).toEqual({ lat: 18.52, lon: 73.86, code: 61, temp: 24.4, t: now });
    resetWeatherForTests();
    expect(await loadWeather('u')).toMatchObject({ on: true, wx: { code: 61 } });
    expect(await loadWeather('other')).toMatchObject({ on: false, wx: null });
  });

  it('stays off when the phone cannot share a location or location is not allowed', async () => {
    setWeatherDepsForTests({ geo: geo({ available: async () => false }) });
    expect(await setWeatherOn('u', true)).toBe('noGeo');
    const ask = jest.fn(async () => false);
    setWeatherDepsForTests({ geo: geo({ ask }) });
    expect(await setWeatherOn('u', true)).toBe('denied');
    expect((await loadWeather('u')).on).toBe(false);
    expect(fetchOk).not.toHaveBeenCalled();
  });

  it('goes back off when no location comes, and stays on without a reading when the weather fails', async () => {
    setWeatherDepsForTests({ geo: geo({ position: async () => null }) });
    expect(await setWeatherOn('u', true)).toBe('failed');
    expect((await loadWeather('u')).on).toBe(false);
    setWeatherDepsForTests({ geo: geo(), fetch: async () => { throw new Error('offline'); } });
    expect(await setWeatherOn('u', true)).toBe('failed');
    expect(await loadWeather('u')).toMatchObject({ on: true, wx: null });
  });

  it('turning it off keeps the last reading but shows no weather', async () => {
    await setWeatherOn('u', true);
    expect(await setWeatherOn('u', false)).toBe('off');
    expect(await loadWeather('u')).toMatchObject({ on: false, wx: { code: 61 } });
  });

  it('asks again only when the reading is over 30 minutes old, from the same place, without the location', async () => {
    await setWeatherOn('u', true);
    const position = jest.fn(async () => ({ lat: 1, lon: 1 }));
    setWeatherDepsForTests({ geo: geo({ position }) });
    fetchOk.mockClear();
    now += WX_STALE_MS - 1;
    await refreshWeather('u');
    expect(fetchOk).not.toHaveBeenCalled();
    now += 2;
    fetchOk.mockResolvedValueOnce({ current: { weather_code: 71, temperature_2m: -1 } });
    await refreshWeather('u');
    expect(fetchOk).toHaveBeenCalledWith(expect.stringContaining('latitude=18.52&longitude=73.86'));
    expect(position).not.toHaveBeenCalled();
    expect((await loadWeather('u')).wx).toMatchObject({ code: 71, temp: -1 });
  });

  it('never asks while it is off', async () => {
    await setWeatherOn('u', true);
    await setWeatherOn('u', false);
    fetchOk.mockClear();
    now += WX_STALE_MS * 2;
    await refreshWeather('u');
    expect(fetchOk).not.toHaveBeenCalled();
  });
});

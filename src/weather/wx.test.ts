import { parseWx, round2, shownKind, WX_STALE_MS, wxFromApi, wxKind, wxLabelParts, wxStale, wxUrl } from './wx';

describe('weather sky rules (Daily Log Next wx*)', () => {
  it('maps Open-Meteo codes to sky kinds', () => {
    expect([0, 1, 2, 3, 45, 48, 51, 57, 61, 67, 80, 82, 71, 77, 85, 86, 95, 99, 10].map(wxKind)).toEqual([
      'clear', 'clear', 'cloud', 'cloud', 'fog', 'fog', 'drizzle', 'drizzle', 'rain', 'rain', 'rain', 'rain', 'snow', 'snow', 'snow', 'snow', 'storm', 'storm', 'clear',
    ]);
  });

  it('asks only for the place rounded to 2 decimals', () => {
    expect(round2(18.52043)).toBe(18.52);
    expect(round2(73.85674)).toBe(73.86);
    expect(wxUrl(18.52043, 73.85674)).toBe('https://api.open-meteo.com/v1/forecast?latitude=18.52&longitude=73.86&current=weather_code,temperature_2m');
  });

  it('reads the answer, rounding the place it keeps, and refuses a broken one', () => {
    expect(wxFromApi(18.5204, 73.8567, { current: { weather_code: 61, temperature_2m: 24.6 } }, 1000)).toEqual({ lat: 18.52, lon: 73.86, code: 61, temp: 24.6, t: 1000 });
    expect(wxFromApi(1, 2, {}, 1)).toBeNull();
    expect(wxFromApi(1, 2, null, 1)).toBeNull();
    expect(wxFromApi(1, 2, { current: { weather_code: 'x', temperature_2m: 3 } }, 1)).toBeNull();
  });

  it('asks again after 30 minutes', () => {
    const w = { lat: 1, lon: 2, code: 0, temp: 20, t: 0 };
    expect(wxStale(w, WX_STALE_MS)).toBe(false);
    expect(wxStale(w, WX_STALE_MS + 1)).toBe(true);
  });

  it('reads the stored reading back, or nothing when it is broken', () => {
    expect(parseWx(JSON.stringify({ lat: 1, lon: 2, code: 3, temp: 4, t: 5 }))).toEqual({ lat: 1, lon: 2, code: 3, temp: 4, t: 5 });
    expect(parseWx(null)).toBeNull();
    expect(parseWx('{oops')).toBeNull();
    expect(parseWx(JSON.stringify({ lat: 1 }))).toBeNull();
  });

  it('labels the row Off, On or with the reading, and shows a sky only when on with a reading', () => {
    const w = { lat: 1, lon: 2, code: 3, temp: 21.4, t: 5 };
    expect(wxLabelParts(false, w)).toEqual({ kind: 'off' });
    expect(wxLabelParts(true, null)).toEqual({ kind: 'on' });
    expect(wxLabelParts(true, w)).toEqual({ kind: 'temp', temp: 21, sky: 'cloud' });
    expect(shownKind(true, w)).toBe('cloud');
    expect(shownKind(false, w)).toBeNull();
    expect(shownKind(true, null)).toBeNull();
  });
});

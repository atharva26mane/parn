import '../i18n';
import { callWaterApi, lookSig } from './callApi';
import { setCallNativeForTests } from './call';
import type { CallLook } from './callSpec';
import { installFakeCallNative } from './fakeCallNative';

const pal = { bg: '#fff', text: '#000', text2: '#333', accent: '#0a0', onAccent: '#fff', line: '#ccc' };
const look = (stopMs = 120_000): CallLook => ({ stopMs, mode: 'system', light: pal, dark: { ...pal, bg: '#000' }, channels: { loud: 'l', full: 'f', quiet: 'q' } });
const item = { id: 'water:2026-12-13:1400', at: new Date(2026, 11, 13, 14, 0), ml: 200, title: 'Water', body: 'Drink 200 ml', userId: 'u', slot: 'water:2026-12-13:1400', lang: 'en', notAfter: new Date(2026, 11, 13, 21, 0) };

afterEach(() => setCallNativeForTests(null));

describe('water sips as call-like alerts', () => {
  it('schedules a call with the sip amount, Drank it and Snooze, and lists it back', async () => {
    const fake = installFakeCallNative();
    const api = callWaterApi(look());
    await api.schedule(item);
    expect(fake.calls.get(item.id)).toMatchObject({ daily: false, at: item.at.getTime(), spec: { body: 'Drink 200 ml', stopMs: 120_000 } });
    expect(fake.data(item.id)).toMatchObject({ userId: 'u', ml: 200, slot: item.slot, v: lookSig(look()) });
    expect(await api.listScheduled()).toEqual([{ id: item.id, at: item.at.getTime(), ml: 200, lang: 'en', text: 'Water\nDrink 200 ml', firstAt: undefined }]);
    expect(fake.calls.get(item.id)?.spec).toMatchObject({ done: 'Drank it', snooze: 'Snooze 10 min', kicker: 'Parn · water' });
    await api.cancel([item.id]);
    expect(fake.calls.size).toBe(0);
  });

  it('a new look (theme or stop time) makes the old alerts look out of date, so they are sent again', async () => {
    installFakeCallNative();
    await callWaterApi(look()).schedule(item);
    const [old] = await callWaterApi(look(30_000)).listScheduled();
    expect(old.lang).toBe('');
  });
});

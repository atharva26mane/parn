import en from '../i18n/locales/en.json';
import hi from '../i18n/locales/hi.json';
import mr from '../i18n/locales/mr.json';
import { heroDate, heroGreetingKey, heroLayers, heroPart, heroScene, layerXml, proverbIndex } from './hero';

/** FNV-1a, a short fingerprint of a string. */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

describe('Home hero', () => {
  it('the same proverb as Daily Log Next on the same day, changing at 5 AM', () => {
    const fri = new Date(2026, 11, 11, 9, 0).getTime();
    expect(en.home.proverbs[proverbIndex(fri, en.home.proverbs.length)]).toBe('Do not put off till tomorrow what you can do today.');
    expect(proverbIndex(new Date(2026, 11, 12, 4, 59).getTime(), 40)).toBe(proverbIndex(fri, 40));
    expect(proverbIndex(new Date(2026, 11, 12, 5, 0).getTime(), 40)).not.toBe(proverbIndex(fri, 40));
  });

  it('40 proverbs in each language', () => {
    expect([en, hi, mr].map((l) => l.home.proverbs.length)).toEqual([40, 40, 40]);
  });

  it('greeting by the hour, no name', () => {
    expect([3, 4, 11, 12, 16, 17, 20, 21].map((h) => heroGreetingKey(new Date(2026, 11, 13, h)))).toEqual(['night', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'night']);
  });

  it('short date as Daily Log Next shows it', () => {
    expect(heroDate(new Date(2026, 11, 11, 9), 'en')).toBe('Fri 11 Dec');
  });

  it('a scene for each theme and part of the day', () => {
    expect([5, 9, 18, 22].map((h) => heroPart(new Date(2026, 11, 13, h)))).toEqual(['dawn', 'day', 'dusk', 'night']);
    for (const th of ['forest', 'volcano', 'himalaya'] as const) {
      const svg = heroScene(th, 'day');
      expect(svg.startsWith('<svg viewBox="0 0 400 250"')).toBe(true);
      expect(svg).not.toBe(heroScene(th, 'night'));
    }
  });

  it('the scene string stays byte for byte as before it was cut into layers', () => {
    const want: Record<string, string> = {
      forestdawn: '0ddb04a3', forestday: 'bd81f53e', forestdusk: 'f5241c34', forestnight: '00da9454',
      volcanodawn: 'cbff5abb', volcanoday: 'd9799852', volcanodusk: '2e9f9046', volcanonight: '0da606ba',
      himalayadawn: '91394de4', himalayaday: '8828c8f6', himalayadusk: '31753ba6', himalayanight: '1f290073',
    };
    for (const th of ['forest', 'volcano', 'himalaya'] as const)
      for (const pt of ['dawn', 'day', 'dusk', 'night'] as const)
        expect(fnv(heroScene(th, pt))).toBe(want[th + pt]);
  });

  it('layers keep each moving part at its old depth', () => {
    const kinds = (th: 'forest' | 'volcano' | 'himalaya', pt: 'day' | 'night') => heroLayers(th, pt).map((l) => (l.kind === 'svg' ? 'svg' : l.fx.map((f) => f.k)[0]));
    expect(kinds('forest', 'night')).toEqual(['svg', 'tw', 'svg', 'mist', 'svg', 'ff']);
    expect(kinds('forest', 'day')).toEqual(['svg', 'mist', 'svg']);
    expect(kinds('volcano', 'night')).toEqual(['svg', 'tw', 'svg', 'glowE', 'svg']);
    expect(kinds('himalaya', 'day')).toEqual(['svg', 'cloud', 'svg']);
    const night = heroLayers('forest', 'night');
    expect(night.flatMap((l) => (l.kind === 'fx' ? l.fx : [])).filter((f) => f.k === 'tw')).toHaveLength(46);
    const first = night[0];
    expect(first.kind === 'svg' && layerXml('forest', 'night', first.body).startsWith('<svg viewBox="0 0 400 250"')).toBe(true);
  });
});

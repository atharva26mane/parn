import en from '../i18n/locales/en.json';
import hi from '../i18n/locales/hi.json';
import mr from '../i18n/locales/mr.json';
import { createHash } from 'crypto';
import { heroDate, heroGreetingKey, heroLayers, heroPart, heroScene, layerXml, proverbIndex } from './hero';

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
      forestdawn: '06b4d7cecb3c', forestday: '25f9f4561b52', forestdusk: 'b72c2714cc65', forestnight: 'fef836e0b3f0',
      volcanodawn: 'cbb6e7c61cc6', volcanoday: '7b196d527333', volcanodusk: '952e0b9c8e54', volcanonight: '66e2ecb18dbf',
      himalayadawn: '68cdded286cf', himalayaday: '5fef9390215b', himalayadusk: 'd12ab20a0f4e', himalayanight: '35dc761dc329',
    };
    for (const th of ['forest', 'volcano', 'himalaya'] as const)
      for (const pt of ['dawn', 'day', 'dusk', 'night'] as const)
        expect(createHash('sha1').update(heroScene(th, pt)).digest('hex').slice(0, 12)).toBe(want[th + pt]);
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

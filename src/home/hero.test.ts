import en from '../i18n/locales/en.json';
import hi from '../i18n/locales/hi.json';
import mr from '../i18n/locales/mr.json';
import { heroDate, heroGreetingKey, heroPart, heroScene, proverbIndex } from './hero';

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
});

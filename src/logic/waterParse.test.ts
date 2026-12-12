import { extractWaterMl, parseWaterAmount, waterUnits } from './waterParse';

describe('parseWaterAmount', () => {
  it.each([
    ['250 ml water', 250, ''],
    ['drank 1.5 l', 1500, ''],
    ['half litre', 500, ''],
    ['2 glasses of water', 400, ''],
    ['a glass', 200, ''],
    ['ek cup paani', 250, ''],
    ['do katori', 200, ''],
    ['water 300 at 9:30 am', 300, ''],
    ['water at 9', 0, 'none'],
    ['water 5', 5, 'unit'],
    ['5 l water', 5000, 'range'],
  ])('%s', (text, ml, why) => {
    const r = parseWaterAmount(text);
    expect(r.ml).toBe(ml);
    expect(r.why).toBe(why);
    expect(r.ok).toBe(why === '');
  });

  it('needs a bottle size for bottles', () => {
    expect(parseWaterAmount('1 bottle').why).toBe('bottle');
    expect(parseWaterAmount('half bottle', waterUnits({ bottle: 1000 })).ml).toBe(500);
  });

  it('uses saved sizes within limits', () => {
    expect(waterUnits({ glass: 300, cup: 5, katori: 150, bottle: 50 })).toEqual({ glass: 300, cup: 250, katori: 150, bottle: 0 });
  });
});

describe('extractWaterMl', () => {
  it.each([
    ['water 250ml', 250],
    ['1 l', 1000],
    ['water 300', 300],
    ['2 glass', 400],
    ['glass', 200],
    ['at 10:30', 0],
  ])('%s', (text, ml) => expect(extractWaterMl(text)).toBe(ml));
});

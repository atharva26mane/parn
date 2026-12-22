import { birdAt, birdsShow, breatheAt, dropsFor, emberAt, flashAt, forestSky, loopAt, makeDrops, pulseAt, puffAt, snowAt, treeWeather, twinkleAt } from './sky';

describe('past-day sky drawing data', () => {
  it('uses the day sky, or the weather colours (DLN body[data-wx][data-mood=day])', () => {
    expect(forestSky(null).top).toBe('#adc4ce');
    expect(forestSky('clear').top).toBe('#adc4ce');
    expect(forestSky('rain')).toEqual(forestSky('drizzle'));
    expect(forestSky('storm').top).toBe('#55646d');
    expect(forestSky('fog')).toEqual(forestSky('snow'));
  });

  it('dims and mists the tree by the weather, and hides birds in rain and snow', () => {
    expect(treeWeather(null)).toEqual({ veil: 0, fog: 0.22 });
    expect(treeWeather('storm')).toEqual({ veil: 0.45, fog: 0.6 });
    expect(treeWeather('fog').fog).toBe(0.92);
    expect(['clear', 'cloud', 'fog'].every((k) => birdsShow(k as 'clear'))).toBe(true);
    expect(['rain', 'drizzle', 'storm', 'snow'].some((k) => birdsShow(k as 'rain'))).toBe(false);
  });

  it('loops with CSS negative delays', () => {
    expect(loopAt(0, 10)).toBe(0);
    expect(loopAt(5, 10)).toBe(0.5);
    expect(loopAt(0, 10, -3)).toBeCloseTo(0.3);
    expect(loopAt(12, 10)).toBeCloseTo(0.2);
  });

  it('makes 46 drops and 30 flakes, the same each time, and half for drizzle', () => {
    const a = makeDrops();
    expect(a.rain).toHaveLength(46);
    expect(a.snow).toHaveLength(30);
    expect(makeDrops()).toEqual(a);
    expect(a.rain.every((d) => d.dur >= 0.55 && d.dur <= 0.95 && d.delay <= 0 && d.delay >= -1.2 && d.left >= 0 && d.left < 100)).toBe(true);
    expect(a.snow.every((d) => d.dur >= 5 && d.dur <= 10)).toBe(true);
    expect(dropsFor('drizzle', a.rain)).toHaveLength(23);
    expect(dropsFor('rain', a.rain)).toHaveLength(46);
    expect(dropsFor('storm', a.rain)).toHaveLength(46);
    expect(dropsFor('snow', a.rain)).toHaveLength(0);
  });

  it('follows DLN keyframes for birds, snow, the flash and the volcano', () => {
    expect(birdAt(0, 400)).toEqual({ x: 440, y: 10 });
    expect(birdAt(0.5, 400)).toEqual({ x: 200, y: -14 });
    expect(birdAt(1, 400)).toEqual({ x: -60, y: 8 });
    expect(snowAt(0.5)).toEqual({ x: 14, y: 150 });
    expect(snowAt(1)).toEqual({ x: -8, y: 300 });
    expect(flashAt(0.5)).toBe(0);
    expect(flashAt(0.92)).toBeCloseTo(0.55);
    expect(flashAt(0.99)).toBe(0);
    expect(breatheAt(0)).toBeCloseTo(0.12);
    expect(breatheAt(0.5)).toBeCloseTo(0.5);
    expect(pulseAt(0.5)).toEqual({ opacity: 1, scale: expect.closeTo(1.05) });
    expect(twinkleAt(0).opacity).toBeCloseTo(0.15);
    expect(puffAt(0.15).opacity).toBeCloseTo(0.65);
    expect(emberAt(1)).toEqual({ opacity: 0, dx: -18, dy: -110 });
  });
});

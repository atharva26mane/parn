import i18n from '../i18n';
import { tiltText, weatherValue } from './useWeatherRow';

const t = i18n.getFixedT('en');

describe('Settings weather and tilt rows', () => {
  it('shows Off, On, or the reading like "21° · cloud"', () => {
    const w = { lat: 1, lon: 2, code: 3, temp: 21.4, t: 0 };
    expect(weatherValue(false, w, t)).toBe('Off');
    expect(weatherValue(true, null, t)).toBe('On');
    expect(weatherValue(true, w, t)).toBe('21° · cloud');
    expect(weatherValue(true, { ...w, code: 95, temp: -0.4 }, i18n.getFixedT('hi'))).toBe('0° · तूफ़ान');
  });

  it('reads the tilt test out like Daily Log Next', () => {
    expect(tiltText(null, t)).toBe('Tap to test');
    expect(tiltText({ tilt: 3.24, count: 41, x: 0.123, reduced: false }, t)).toBe('tilt 3.2 | motion 41 (0.1)');
    expect(tiltText({ tilt: 0, count: 0, x: null, reduced: true }, t)).toBe('tilt 0.0 | motion 0 (-) | reduced motion ON');
  });
});

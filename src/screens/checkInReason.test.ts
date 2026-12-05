import { reasonKey } from './CheckInScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../db', () => ({}));
jest.mock('../theme', () => ({ useTheme: () => ({}) }));
jest.mock('../components/ui/Button', () => ({ Button: () => null }));
jest.mock('../components/ui/Chip', () => ({ Chip: () => null }));
jest.mock('../components/ui/FacesRow', () => ({ FacesRow: () => null, faceToScore: (i: number) => i, scoreToFace: (i: number) => i }));

describe('check-in reason line', () => {
  it('explains good sleep, rough night and night water', () => {
    expect(reasonKey({ sleep_quality: 8, night_wakeups: 0, night_water: 'none' })).toBe('good');
    expect(reasonKey({ sleep_quality: 2, night_wakeups: 1, night_water: 'none' })).toBe('poor');
    expect(reasonKey({ sleep_quality: 8, night_wakeups: 3, night_water: 'sips' })).toBe('poor');
    expect(reasonKey({ sleep_quality: 8, night_wakeups: 0, night_water: 'glass' })).toBe('drankNight');
  });
});

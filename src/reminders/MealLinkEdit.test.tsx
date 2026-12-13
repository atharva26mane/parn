import { fireEvent, render, screen } from '@testing-library/react-native';
import { init, t } from 'i18next';
import { buildTheme, ThemeProvider } from '../theme/core';
import { mealLine } from '../home/NextUp';
import { mealWhen } from '../add/describe';
import { MealLinkEdit } from './MealLinkEdit';
import type { MealLink } from './mealLink';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.gap !== undefined ? `${key}:${String(o.gap)}` : key) }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = (link: MealLink, onChange: (l: MealLink) => void) => render(<ThemeProvider theme={theme}><MealLinkEdit link={link} onChange={onChange} /></ThemeProvider>);

describe('MealLinkEdit', () => {
  it('changes the meal and the gap, and switching side picks that side\'s default gap', async () => {
    const onChange = jest.fn();
    await show({ meal: 'lunch', side: 'after', gap: 20 }, onChange);
    expect(screen.getByTestId('meal-link-gap-15')).toBeTruthy();
    expect(screen.queryByTestId('meal-link-gap-45')).toBeNull();
    await fireEvent.press(screen.getByTestId('meal-link-gap-30'));
    expect(onChange).toHaveBeenLastCalledWith({ meal: 'lunch', side: 'after', gap: 30 });
    await fireEvent.press(screen.getByRole('radio', { name: 'reminders.meal.mealsCap.dinner' }));
    expect(onChange).toHaveBeenLastCalledWith({ meal: 'dinner', side: 'after', gap: 20 });
    await fireEvent.press(screen.getByRole('radio', { name: 'reminders.meal.sideCap.before' }));
    expect(onChange).toHaveBeenLastCalledWith({ meal: 'lunch', side: 'before', gap: 30 });
  });
});

describe('meal reason lines', () => {
  beforeAll(async () => {
    await init({ lng: 'en', resources: { en: { translation: require('../i18n/locales/en.json') } } });
  });
  it('says the gap and meal, or that a logged meal moved it', () => {
    const base = { meal: 'lunch' as const, side: 'after' as const, gap: 20, skipped: false };
    expect(mealWhen(t, base)).toBe('20 min after lunch');
    expect(mealLine(t, { ...base, moved: false, at: new Date(2026, 11, 5, 13, 35) })).toBe('20 min after lunch');
    expect(mealLine(t, { ...base, moved: true, at: new Date(2026, 11, 5, 13, 52) })).toMatch(/^After lunch · moved to 1(3:52|:52 PM)$/);
  });
});

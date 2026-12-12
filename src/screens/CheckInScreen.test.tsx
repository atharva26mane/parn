import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { saveProfile } from '../db/profile';
import { getCheckIn } from '../db/checkins';
import { getSleepRecord } from '../db/wellbeing';
import { dayKey } from '../lib/day';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { CheckInScreen } from './CheckInScreen';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const theme = buildTheme({ name: 'forest', dark: false });
const show = (onClose = jest.fn()) =>
  render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><CheckInScreen visible userId={U} name="Asha Rao" onClose={onClose} /></ThemeProvider></MotionProvider></GestureHandlerRootView>);

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '06:30', sleep_time: '23:00' });
});

describe('morning welcome', () => {
  it('saves sleep as a record, then asks the three questions and says thank you', async () => {
    await show();
    await waitFor(() => expect(screen.getByText('How did you sleep?', { exact: false })).toBeTruthy());
    expect(screen.getByText(/Asha/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('welcome-bed'), '23:30');
    await fireEvent.changeText(screen.getByTestId('welcome-wake'), '7:00');
    expect(screen.getByText('You slept 7 h 30 min.')).toBeTruthy();
    await fireEvent(screen.getByTestId('welcome-sleep'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    await fireEvent.press(screen.getByTestId('welcome-save'));
    await waitFor(() => expect(screen.getByTestId('welcome-wakeups-1')).toBeTruthy());
    const key = dayKey(new Date());
    expect(await getSleepRecord(mockDb, U, key)).toMatchObject({ bed: '23:30', wake: '07:00', hours: 7.5, quality: 2, skipped: false, src: 'welcome' });
    expect((await getCheckIn(mockDb, U, key))?.sleep_quality).toBe(3);

    await fireEvent.press(screen.getByTestId('welcome-wakeups-1'));
    await waitFor(() => expect(screen.getByTestId('welcome-breakfast-yes')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('welcome-breakfast-yes'));
    await waitFor(() => expect(screen.getByTestId('welcome-finish')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('welcome-finish'));
    await waitFor(() => expect(screen.getByText('Thank you, Asha. Have a lovely day.')).toBeTruthy());
    expect(screen.getByText('You slept 7 h 30 min and woke up at 07:00.')).toBeTruthy();
    expect(await getCheckIn(mockDb, U, key)).toMatchObject({ night_wakeups: 1, breakfast: 'yes', energy: 5, status: 'done' });
  });

  it('refuses a time it cannot read', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('welcome-bed')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('welcome-bed'), 'late');
    await fireEvent.press(screen.getByTestId('welcome-save'));
    expect(screen.getByText('Type a time like 07:30.')).toBeTruthy();
    expect(await getSleepRecord(mockDb, U, dayKey(new Date()))).toBeNull();
  });

  it('skips for today and keeps a skipped sleep record', async () => {
    const onClose = jest.fn();
    await show(onClose);
    await waitFor(() => expect(screen.getByTestId('welcome-skip')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('welcome-skip'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const key = dayKey(new Date());
    expect((await getCheckIn(mockDb, U, key))?.status).toBe('skipped');
    expect(await getSleepRecord(mockDb, U, key)).toMatchObject({ skipped: true });
  });
});

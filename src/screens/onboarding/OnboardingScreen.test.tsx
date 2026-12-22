import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../../i18n';
import { createTestDb } from '../../db/testDb';
import type { Db } from '../../db/types';
import { getProfile, getSetting, saveProfile, setSetting } from '../../db/profile';
import { getOnboardingStep } from '../../db/onboarding';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { MotionProvider } from '../../theme/motion';
import { OnboardingScreen } from './OnboardingScreen';

let mockDb: Db;
const mockPrefs = { language: 'en', setLanguage: jest.fn() };
const mockCallAi = jest.fn();
jest.mock('../../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('../../ai/invoke', () => ({ supabaseInvoke: jest.fn() }));
jest.mock('../../ai/client', () => ({ callAi: (...a: unknown[]) => mockCallAi(...a) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../../theme', () => ({ ...jest.requireActual('../../theme'), usePreferences: () => mockPrefs }));

const U = 'user-a';
const theme = buildTheme({ name: 'forest', dark: false });
const show = (props: { mode?: 'first' | 'redo'; onDone?: () => void } = {}) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <OnboardingScreen userId={U} googleName="Asha" mode={props.mode} onDone={props.onDone ?? jest.fn()} />
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
const next = () => fireEvent.press(screen.getByTestId('onb-next'));

beforeEach(async () => {
  mockDb = await createTestDb();
  mockCallAi.mockReset();
});

it('walks the first run in DLN order with Parn steps, and feeds the profile', async () => {
  const onDone = jest.fn();
  await show({ onDone });
  await screen.findByText('Choose your language');
  expect(screen.queryByTestId('onb-skipall')).toBeNull();
  await next();
  await screen.findByText("Welcome. Let's set up Parn.");
  await next();
  await screen.findByText('Your privacy');
  expect(screen.queryByTestId('onb-skipall')).toBeNull();
  await next();
  await screen.findByText('What do you want from this app?');
  await fireEvent.press(screen.getByTestId('onb-goal-water'));
  await fireEvent.press(screen.getByTestId('onb-goal-gain'));
  await next();
  await screen.findByText('What matters most?');
  await next();
  await screen.findByText('A little about you');
  await next();
  await screen.findByText('How active are you?');
  await fireEvent.press(screen.getByTestId('onb-act-active'));
  await next();
  await screen.findByText('Your usual day');
  await next();
  await screen.findByText('Stay gently on track');
  await fireEvent.press(screen.getByTestId('onb-notnow'));
  await screen.findByText('Anything else?');
  await next();
  await screen.findByText('Your plan, Asha');
  // 65 kg: 2275 ml rounds to 2250, plus 500 for very active.
  expect(screen.getByText('2750 ml')).toBeTruthy();
  expect(screen.getByText('From your weight and activity')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('onb-water-more'));
  expect(screen.getByText('3000 ml')).toBeTruthy();
  expect(screen.queryByTestId('onb-ask-ai')).toBeNull();
  await next();
  await waitFor(() => expect(onDone).toHaveBeenCalled(), { timeout: 2000 });
  const p = await getProfile(mockDb, U);
  expect(p).toMatchObject({ name: 'Asha', age: 25, wake_time: '06:30', sleep_time: '23:00', daily_goal_ml: 3000, breakfast_time: '08:30', lunch_time: '13:00', dinner_time: '20:30' });
  expect(JSON.parse((await getSetting(mockDb, `plan.profile:${U}`)) ?? '{}')).toMatchObject({ goals: ['water', 'gain'], weight: 65, height: 170, activity: 'active' });
  expect(await getOnboardingStep(mockDb, U)).toBeNull();
});

it('resumes a half-done first run at the saved step', async () => {
  await show();
  await screen.findByText('Choose your language');
  await next();
  await screen.findByText("Welcome. Let's set up Parn.");
  await next();
  await screen.findByText('Your privacy');
  await waitFor(async () => expect(await getSetting(mockDb, `onboarding.draft:${U}`)).toContain('privacy'));
  await screen.unmount();
  await show();
  await screen.findByText('Your privacy');
});

it('redo starts at goals with the saved answers and keeps the first run marked done', async () => {
  await saveProfile(mockDb, U, { name: 'Asha', age: 40, wake_time: '07:00', sleep_time: '22:30', daily_goal_ml: 2000 });
  await setSetting(mockDb, `plan.profile:${U}`, JSON.stringify({ goals: ['sleep'], weight: 80, height: 180, activity: 'light' }));
  await setSetting(mockDb, `onboarding.done:${U}`, 'true');
  const onDone = jest.fn();
  await show({ mode: 'redo', onDone });
  await screen.findByText('What do you want from this app?');
  expect(screen.getByTestId('onb-goal-sleep').props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.queryByTestId('onb-back')).toBeNull();
  await fireEvent.press(screen.getByTestId('onb-skipall'));
  expect(onDone).toHaveBeenCalled();
  expect((await getProfile(mockDb, U))?.daily_goal_ml).toBe(2000);
});

it('Skip all on the first run marks it done and keeps the defaults', async () => {
  const onDone = jest.fn();
  await show({ onDone });
  await screen.findByText('Choose your language');
  await next();
  await screen.findByText("Welcome. Let's set up Parn.");
  await next();
  await screen.findByText('Your privacy');
  await next();
  await screen.findByText('What do you want from this app?');
  await fireEvent.press(screen.getByTestId('onb-skipall'));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(await getOnboardingStep(mockDb, U)).toBeNull();
  expect((await getProfile(mockDb, U))?.daily_goal_ml).toBe(2500);
});

it('asks the AI only after a tap on the card, and its picks only change the switches', async () => {
  await setSetting(mockDb, `ai_on:${U}`, 'true');
  mockCallAi.mockResolvedValue({ text: JSON.stringify({ keep: ['sleep'], categories: [] }) });
  await show({ mode: 'redo' });
  await screen.findByText('What do you want from this app?');
  for (let i = 0; i < 5; i++) {
    await next();
    await act(async () => undefined);
  }
  await screen.findByText('Your plan, Asha');
  expect(mockCallAi).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('onb-ask-ai'));
  await screen.findByText('PICKED FOR YOU');
  expect(mockCallAi).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('onb-cat-sleep')).toBeTruthy();
  expect(screen.queryByTestId('onb-cat-stool')).toBeNull();
  expect(await getSetting(mockDb, `plan.profile:${U}`)).toBeNull();
});

it('stops on the rhythm step when wake and bed are the same', async () => {
  await saveProfile(mockDb, U, { wake_time: '07:00', sleep_time: '07:00' });
  await show({ mode: 'redo' });
  await screen.findByText('What do you want from this app?');
  for (let i = 0; i < 4; i++) {
    await next();
    await act(async () => undefined);
  }
  await screen.findByText('Your usual day');
  await next();
  await screen.findByText('Wake and bed times need to be different.');
});

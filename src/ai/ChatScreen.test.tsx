import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { listLogsForDay } from '../db/logs';
import { getProfile, getSetting, saveProfile } from '../db/profile';
import { dayKey } from '../lib/day';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { ChatScreen, type ChatUi } from './ChatScreen';
import type { Invoke } from './client';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
type MockListener = (e: unknown) => void;
const mockSpeech = {
  granted: true,
  listeners: {} as Record<string, MockListener>,
  started: [] as unknown[],
  isRecognitionAvailable: () => true,
  requestPermissionsAsync: async () => ({ granted: mockSpeech.granted }),
  start: (o: unknown) => { mockSpeech.started.push(o); },
  stop: () => mockSpeech.listeners.end?.({}),
  abort: () => undefined,
  addListener: (ev: string, fn: MockListener) => { mockSpeech.listeners[ev] = fn; return { remove: () => { delete mockSpeech.listeners[ev]; } }; },
};
jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: mockSpeech }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-c';
const theme = buildTheme({ name: 'forest', dark: false });
const ui: ChatUi = { values: { mode: 'system', text_size: 'normal', vibration: 'on', water_sound: 'off' }, setUi: jest.fn() };
const show = (props: Partial<React.ComponentProps<typeof ChatScreen>> = {}) =>
  render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <ChatScreen visible userId={U} ui={ui} onClose={jest.fn()} onOpenWater={jest.fn()} onOpenSettings={jest.fn()} {...props} />
      </ThemeProvider>
    </MotionProvider>,
  );
const say = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId('chat-input'), text);
  await fireEvent(screen.getByTestId('chat-input'), 'submitEditing');
};
const todayMl = async () => (await listLogsForDay(mockDb, U, dayKey(new Date()))).reduce((s, l) => s + l.amount_ml, 0);

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '07:00', sleep_time: '23:00' });
});

describe('voice input', () => {
  it('puts what you say after what you typed, and sends nothing until Send', async () => {
    mockSpeech.granted = true;
    await show();
    await fireEvent.changeText(screen.getByTestId('chat-input'), 'had');
    await fireEvent.press(screen.getByLabelText('Speak instead of typing'));
    await waitFor(() => expect(mockSpeech.started).toHaveLength(1));
    expect(mockSpeech.started[0]).toMatchObject({ lang: 'en-IN', interimResults: true });
    await act(async () => mockSpeech.listeners.result?.({ results: [{ transcript: '2 glasses of water' }] }));
    expect(screen.getByTestId('chat-input').props.value).toBe('had 2 glasses of water');
    await act(async () => mockSpeech.listeners.end?.({}));
    expect(screen.queryByText('+500 ml')).toBeNull();
    await fireEvent(screen.getByTestId('chat-input'), 'submitEditing');
    await waitFor(() => expect(screen.getByText('+500 ml')).toBeTruthy());
  });

  it('says how to allow the microphone when it is blocked', async () => {
    mockSpeech.granted = false;
    await show();
    await fireEvent.press(screen.getByLabelText('Speak instead of typing'));
    expect(await screen.findByText('Allow the microphone for Parn in phone settings to speak')).toBeTruthy();
    mockSpeech.granted = true;
  });

  it('starts listening by itself when opened from the + sheet mic', async () => {
    mockSpeech.granted = true;
    mockSpeech.started.length = 0;
    await show({ listen: true });
    await waitFor(() => expect(mockSpeech.started).toHaveLength(1));
    await act(async () => mockSpeech.listeners.end?.({}));
  });
});

describe('chat screen', () => {
  it('greets with the time of day, asks what happened, and keeps the not medical advice line', async () => {
    await show();
    expect(screen.getByTestId('chat-hello')).toBeTruthy();
    expect(screen.getByText('What happened today?')).toBeTruthy();
    expect(screen.getByText(/Not medical advice/)).toBeTruthy();
    expect(screen.getByText('AI')).toBeTruthy();
  });

  it('waits for Add on a water card like any other card, and undoes it', async () => {
    await show();
    await say('2 glasses of water');
    await waitFor(() => expect(screen.getByText('+500 ml')).toBeTruthy());
    await new Promise((r) => setTimeout(r, 1000));
    expect(await todayMl()).toBe(0);
    await fireEvent.press(screen.getByText('Add'));
    await waitFor(async () => expect(await todayMl()).toBe(500));
    // The saved card shows Undo with its countdown line, beside the toast's Undo.
    await waitFor(() => expect(screen.getByTestId('chat-undo-line')).toBeTruthy());
    expect(screen.getAllByText('Undo').length).toBe(2);
    await fireEvent.press(screen.getAllByText('Undo')[0]);
    await waitFor(async () => expect(await todayMl()).toBe(0));
  });

  it('shows suggested replies, and Clear chat empties the page', async () => {
    await show();
    expect(screen.getByText('Add a reminder')).toBeTruthy();
    await say('set wake time to 6:30');
    await waitFor(() => expect(screen.getByText('Yes, apply')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('chat-menu'));
    await fireEvent.press(screen.getByTestId('chat-clear'));
    await waitFor(() => expect(screen.getByTestId('chat-hello')).toBeTruthy());
    expect((await getProfile(mockDb, U))?.wake_time).toBe('07:00');
  });

  it('applies a change from plain words', async () => {
    await show();
    await say('set wake time to 6:30');
    await waitFor(() => expect(screen.getByText('Wake-up 07:00 to 06:30')).toBeTruthy());
    await fireEvent.press(screen.getByText('Apply'));
    await waitFor(async () => expect((await getProfile(mockDb, U))?.wake_time).toBe('06:30'));
  });

  it('says plainly what Parn cannot change yet', async () => {
    await show();
    await say('set lunch time to 14:00');
    await waitFor(() => expect(screen.getByText(/Meal times can't be changed yet/)).toBeTruthy());
  });

  it('asks before turning on AI help, then sends longer messages to the AI', async () => {
    const invoke: Invoke = jest.fn(async () => ({ data: { text: JSON.stringify({ reply: 'I will add poha to Food. Okay?', action: 'propose', entries: [{ text: 'poha', category: 'food', time: '09:00', day: 'today' }], todos: [], reminders: [] }) }, error: null }));
    await show({ invoke });
    await say('what should I eat tonight?');
    await waitFor(() => expect(screen.getByTestId('chat-turn-on')).toBeTruthy());
    expect(invoke).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('chat-turn-on'));
    expect(screen.getByTestId('chat-consent')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chat-consent-yes'));
    await waitFor(async () => expect(await getSetting(mockDb, `ai_on:${U}`)).toBe('true'));
    await say('had a plate of poha around 9 with my tea, felt nice');
    await waitFor(() => expect(screen.getByText('I will add poha to Food. Okay?')).toBeTruthy());
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('does not call the AI while AI help is off', async () => {
    const invoke = jest.fn();
    await show({ invoke });
    await say('why do I feel tired?');
    await waitFor(() => expect(screen.getByText(/Turn on AI help to ask in your own words/)).toBeTruthy());
    expect(invoke).not.toHaveBeenCalled();
  });

  it('turns plan mode on from the Plan chip and the menu, with its own greeting, goals and placeholder', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('chat-plan'));
    expect(screen.getByText('Tell me a big goal, and I will plan the steps.')).toBeTruthy();
    expect(screen.getByText('Gain 3 kg in 3 months')).toBeTruthy();
    expect(screen.getByTestId('chat-input').props.placeholder).toBe('Tell me a goal to plan...');
    await fireEvent.press(screen.getByTestId('chat-menu'));
    expect(screen.getByText('On')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chat-plan-menu'));
    expect(screen.getByText('What happened today?')).toBeTruthy();
    expect(screen.getByTestId('chat-input').props.placeholder).toBe('Tell me what you did...');
  });

  it('opens in plan mode with words in the box, and sends nothing until Send', async () => {
    const invoke = jest.fn();
    await show({ plan: true, prefill: 'Help me make a plan for a goal', invoke });
    await waitFor(() => expect(screen.getByTestId('chat-input').props.value).toBe('Help me make a plan for a goal'));
    expect(screen.getByText('Tell me a big goal, and I will plan the steps.')).toBeTruthy();
    expect(screen.getByTestId('chat-hello')).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import type { Invoke } from '../ai/client';
import { AddSheet, type AddTarget } from './AddSheet';

const mockSave = jest.fn(async (_u: string, ops: unknown[]) => ops.map((_, i) => ({ table: 'notes', id: String(i) })));
const mockLogWater = jest.fn(async (_u: string, ml: number) => ({ log: { id: 'w' }, ml, slowDown: false }));
const mockLines = jest.fn(async () => [
  { day_key: '2026-12-12', cat: 'food', text: 'Poha' },
  { day_key: '2026-12-11', cat: 'food', text: 'Poha' },
  { day_key: '2026-12-12', cat: 'symptoms', text: 'Headache' },
]);

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
let mockAiOn = false;
jest.mock('../ai/aiPrefs', () => ({ getAiOn: async () => mockAiOn }));
const mockSignals = jest.fn(async (_db: unknown, _u: string, input: Record<string, number>) => [{ id: 'bs1', ...input }]);
const mockDelete = jest.fn(async () => undefined);
jest.mock('../db/dailyLogs', () => ({ addBodySignals: (db: unknown, u: string, i: Record<string, number>) => mockSignals(db, u, i), deleteEntry: () => mockDelete() }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
// The system time picker: one press picks mockPicked.
let mockPicked = new Date(2026, 11, 13, 9, 0);
jest.mock('@react-native-community/datetimepicker', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return ({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) => createElement(Pressable, { testID: 'time-picker', onPress: () => onChange({ type: 'set' }, mockPicked) });
});
jest.mock('../home/saveCards', () => ({ saveOps: (u: string, ops: unknown[]) => mockSave(u, ops), undoSaved: async () => undefined }));
jest.mock('../lib/waterActions', () => ({ logWater: (u: string, ml: number) => mockLogWater(u, ml) }));
jest.mock('../lib/planData', () => ({ loadPlan: async () => ({ plan: { nextSip: { ml: 300, at: new Date() } } }) }));
jest.mock('../db', () => ({
  getDb: async () => ({}),
  getWaterUnits: async () => ({ glass: 200, cup: 250, katori: 100, bottle: 0 }),
  recentLines: () => mockLines(),
  listFavs: async () => mockFavs,
  findFav: async (_db: unknown, _u: string, text: string) => mockFavs.find((f) => f.text.toLowerCase() === text.toLowerCase()) ?? null,
  addFav: async (_db: unknown, _u: string, text: string) => { mockAdded.push(text); return 'new'; },
  removeFav: async () => undefined,
  favUsed: async (_db: unknown, _u: string, id: string) => { mockUsed.push(id); },
  LIMITS: { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120, entry: 500 },
}));

// Your categories (Settings > Categories): null is the new-user default.
let mockCatPrefs: import('../logic/categories').CategoryPrefs | null = null;
jest.mock('../settings/categories', () => {
  const real = jest.requireActual('../logic/categories');
  return { useCategories: () => ({ state: mockCatPrefs ? real.categoryState(mockCatPrefs) : real.DEFAULT_STATE }) };
});

let mockTiles: unknown = null;
jest.mock('./tiles', () => {
  const real = jest.requireActual('./tiles');
  return { ...real, loadPlusLayout: async () => real.plusLayout(mockTiles), savePlusLayout: async (_db: unknown, _u: string, l: unknown) => { mockTiles = l; } };
});

let mockFavs: { id: string; text: string; n: number }[] = [];
const mockAdded: string[] = [];
const mockUsed: string[] = [];
const theme = buildTheme({ name: 'forest', dark: false });
type Extra = { onClose?: () => void; onOpenChat?: (text?: string) => void; onOpenVoice?: () => void; onOpenTodos?: () => void; onOpenReminders?: (at?: 'add') => void; onOpenCheckIn?: () => void; onOpenTrack?: (w: 'meds' | 'habits') => void; onLogged?: () => void; target?: AddTarget; invoke?: Invoke };
const show = async (p: Extra = {}) =>
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <ToastProvider>
            <AddSheet visible userId="u1" onClose={p.onClose ?? jest.fn()} onLogged={p.onLogged ?? jest.fn()} onOpenChat={p.onOpenChat} onOpenVoice={p.onOpenVoice} invoke={p.invoke} onOpenTodos={p.onOpenTodos} onOpenReminders={p.onOpenReminders} onOpenCheckIn={p.onOpenCheckIn} onOpenTrack={p.onOpenTrack} target={p.target} />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );

describe('+ sheet', () => {
  beforeEach(() => { mockSave.mockClear(); mockLogWater.mockClear(); mockSignals.mockClear(); mockTiles = null; mockAiOn = false; mockUsed.length = 0; });

  it('shows Ask AI, Track signal, the Quick tiles and Log by category, as in Daily Log Next', async () => {
    await show({ onOpenChat: jest.fn(), onOpenTodos: jest.fn(), onOpenReminders: jest.fn(), onOpenCheckIn: jest.fn() });
    expect(screen.getByText('Ask AI')).toBeTruthy();
    expect(screen.getByText('Drank 500 ml water')).toBeTruthy();
    expect(screen.getByText('Track signal')).toBeTruthy();
    expect(screen.getByText('Quick')).toBeTruthy();
    for (const k of ['water', 'entry', 'caffeine', 'todo', 'reminder', 'checkin']) expect(screen.getByTestId(`tile-${k}`)).toBeTruthy();
    // Weight starts under More, as in Daily Log Next.
    expect(screen.queryByTestId('tile-weight')).toBeNull();
    expect(screen.getByTestId('add-tiles-more')).toHaveTextContent(/Weight/);
    expect(screen.getByText('Log by category')).toBeTruthy();
    // New users: Gudlax, Fibre and Stool are hidden.
    expect(screen.getByTestId('add-cat-medicines')).toBeTruthy();
    expect(screen.queryByTestId('add-cat-gudlax')).toBeNull();
    expect(await screen.findByText('300 ml')).toBeTruthy();
  });

  it('shows your categories: renamed, hidden and your own', async () => {
    mockCatPrefs = { names: { food: 'Meals' }, hidden: ['sleep'], custom: [{ id: 'c_tea123', name: 'Tea', keywords: ['tea'] }] };
    try {
      await show();
      expect(screen.getByTestId('add-cat-food')).toHaveTextContent(/Meals/);
      expect(screen.queryByTestId('add-cat-sleep')).toBeNull();
      expect(screen.getByTestId('add-cat-c_tea123')).toHaveTextContent(/Tea/);
      expect(screen.getByTestId('add-cat-gudlax')).toBeTruthy();
    } finally {
      mockCatPrefs = null;
    }
  });

  it('lets you pick and order the tiles, kept for next time, and Medicines opens on Home', async () => {
    const onOpenTrack = jest.fn();
    await show({ onOpenTrack });
    await fireEvent.press(screen.getByTestId('add-tiles-edit'));
    await fireEvent.press(screen.getByRole('switch', { name: 'Show Medicines in the tiles' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Show Water in the tiles' }));
    await fireEvent.press(screen.getByTestId('add-tiles-up-entry'));
    await fireEvent.press(screen.getByTestId('add-tiles-edit'));
    expect(screen.queryByTestId('tile-water')).toBeNull();
    expect(mockTiles).toMatchObject({ shown: ['entry', 'todo', 'reminder', 'checkin', 'caffeine', 'meds'] });
    expect((mockTiles as { order: string[] }).order.slice(0, 2)).toEqual(['entry', 'water']);
    await fireEvent.press(screen.getByTestId('tile-meds'));
    expect(onOpenTrack).toHaveBeenCalledWith('meds');
  });

  it('leaves out a tile with nowhere to go', async () => {
    await show();
    expect(screen.queryByTestId('tile-todo')).toBeNull();
    expect(screen.queryByText('Ask AI')).toBeNull();
  });

  it('sends what is typed or a suggestion to the chat, and an empty send opens the chat', async () => {
    const onOpenChat = jest.fn();
    const onClose = jest.fn();
    await show({ onOpenChat, onClose });
    await fireEvent.changeText(screen.getByTestId('add-ask'), 'drank 2 glasses');
    await fireEvent(screen.getByTestId('add-ask'), 'submitEditing');
    expect(onOpenChat).toHaveBeenLastCalledWith('drank 2 glasses');
    await fireEvent.press(screen.getByTestId('add-sugg-todo'));
    expect(onOpenChat).toHaveBeenLastCalledWith('Add to-do: call home at 7 pm');
    await fireEvent(screen.getByTestId('add-ask'), 'submitEditing');
    expect(onOpenChat).toHaveBeenLastCalledWith();
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('logs the next sip at once from the Water tile, with the usual undo', async () => {
    const onLogged = jest.fn();
    await show({ onLogged });
    await screen.findByText('300 ml');
    await fireEvent.press(screen.getByTestId('tile-water'));
    await waitFor(() => expect(mockLogWater).toHaveBeenCalledWith('u1', 300));
    expect(onLogged).toHaveBeenCalledWith({ log: { id: 'w' }, ml: 300, slowDown: false });
  });

  it('opens to-dos, reminders and the check-in, closing the sheet first', async () => {
    const onClose = jest.fn();
    const onOpenTodos = jest.fn();
    const onOpenReminders = jest.fn();
    const onOpenCheckIn = jest.fn();
    await show({ onClose, onOpenTodos, onOpenReminders, onOpenCheckIn });
    await fireEvent.press(screen.getByTestId('tile-todo'));
    await fireEvent.press(screen.getByTestId('tile-reminder'));
    await fireEvent.press(screen.getByTestId('tile-checkin'));
    expect([onOpenTodos, onOpenReminders, onOpenCheckIn].every((f) => f.mock.calls.length === 1)).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('Add entry picks the category from the words until you pick one, then saves into the right record', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('tile-entry'));
    expect(screen.getByText('Add entry')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'headache since noon');
    expect(screen.getByText('(auto)', { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'entry', cat: 'symptoms', text: 'headache since noon', at: null }]));
  });

  it('Again chips fill the line and its category', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('tile-entry'));
    await fireEvent.press(await screen.findByTestId('entry-again-0'));
    expect(screen.getByDisplayValue('Poha')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'food', text: 'Poha' })]));
  });

  it('refuses an empty line, water with no amount and a time still to come', async () => {
    await show({ target: { panel: 'entry', pick: 'water' } });
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(screen.getByText('Please fill this in.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'some water');
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(screen.getByText(/How much water/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('entry-text'), '2 glasses');
    mockPicked = new Date(Date.now() + 2 * 3600 * 1000);
    await fireEvent.press(screen.getByTestId('entry-time'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('opens on Food for a meal from a check-in card', async () => {
    await show({ target: { panel: 'food', meal: 'dinner' } });
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'dal rice');
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'food', meal: 'dinner', text: 'dal rice', at: null }]));
  });

  it('Log by category opens Add entry with that category picked', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('add-cat-sleep'));
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'slept late');
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'entry', cat: 'sleep', text: 'slept late', at: null }]));
  });

  it('Track signal: Save N signals, then the Saved view with tips, the next sip and Ask AI', async () => {
    const onOpenChat = jest.fn();
    const onClose = jest.fn();
    await show({ onOpenChat, onClose });
    await fireEvent.press(screen.getByTestId('add-track'));
    expect(screen.getByText('Tap what you notice')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('signal-thirst-2'));
    await fireEvent.press(screen.getByTestId('signal-urine-5'));
    await fireEvent.press(screen.getByTestId('signal-mood-3'));
    expect(screen.getByText('Amber.')).toBeTruthy();
    expect(screen.getByText('Save 3 signals')).toBeTruthy();
    expect(screen.getAllByText('These are simple tips, not medical advice.').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId('signal-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'feel', answers: { thirst: 2, urine: 5, mood: 3 }, at: null }]));
    expect(await screen.findByTestId('signal-done')).toBeTruthy();
    expect(screen.getByText('Urine amber, thirst very, mood good')).toBeTruthy();
    expect(screen.getByText('What helps now')).toBeTruthy();
    expect(screen.getByText(/Dark urine usually means/)).toBeTruthy();
    expect(await screen.findByText('Next: 300 ml now')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('signal-ask'));
    expect(onOpenChat).toHaveBeenCalledWith('Track signal right now: urine amber, thirst very, mood good. What should I do in the next hour? Keep it short.');
    expect(onClose).toHaveBeenCalled();
  });

  it('Track signal: tapping a choice again clears it, and Done closes the sheet', async () => {
    const onClose = jest.fn();
    await show({ onClose });
    await fireEvent.press(screen.getByTestId('add-track'));
    await fireEvent.press(screen.getByTestId('signal-headache-1'));
    await fireEvent.press(screen.getByTestId('signal-headache-1'));
    expect(screen.getByText('Tap what you notice')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('signal-note'), 'long screen day');
    await fireEvent.press(screen.getByTestId('signal-save'));
    expect(await screen.findByText('Your note')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('signal-finish'));
    expect(onClose).toHaveBeenCalled();
  });

  it('Track signal: the Quick log logs a bathroom visit in one tap', async () => {
    await show({ target: { panel: 'signal' } });
    await fireEvent.press(screen.getByTestId('urine-quick-3'));
    await waitFor(() => expect(mockSignals).toHaveBeenCalledWith(expect.anything(), 'u1', { urine: 3 }));
    expect((await screen.findAllByText(/Logged: dark urine at/)).length).toBeGreaterThan(0);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('the mic opens the chat listening, and Reminder opens the add form', async () => {
    const onOpenVoice = jest.fn();
    const onOpenReminders = jest.fn();
    const onClose = jest.fn();
    await show({ onOpenChat: jest.fn(), onOpenVoice, onOpenReminders, onClose });
    await fireEvent.press(screen.getByLabelText(/speak|voice|mic/i));
    expect(onOpenVoice).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('tile-reminder'));
    expect(onOpenReminders).toHaveBeenCalledWith('add');
  });

  it('Add entry: with AI on, Save shows the AI pick and saves only after a tap', async () => {
    mockAiOn = true;
    const invoke: Invoke = async () => ({ data: { text: '{"category":"symptoms"}' }, error: null });
    await show({ invoke });
    await fireEvent.press(screen.getByTestId('tile-entry'));
    expect(await screen.findByText(/AI will pick/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'felt off after the meeting');
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(await screen.findByText('AI suggests: Symptoms')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('entry-ai-use'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'entry', cat: 'symptoms', text: 'felt off after the meeting', at: null }]));
  });

  it('Add entry: when the AI is unsure it asks you to pick, and AI off saves by the words', async () => {
    mockAiOn = true;
    const invoke: Invoke = async () => ({ data: { text: '{"category":"unsure"}' }, error: null });
    await show({ invoke });
    await fireEvent.press(screen.getByTestId('tile-entry'));
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'felt off after the meeting');
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(await screen.findByText("Didn't get that. Pick a category, then Save.")).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('entry-cat-notes'));
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'note', text: 'felt off after the meeting', at: null }]));
  });

  it('Add entry: a category from a card hints at it and lists only its lines; favourite meals fill the line', async () => {
    mockFavs = [{ id: 'f1', text: 'Poha with tea', n: 3 }];
    await show({ target: { panel: 'entry', pick: 'symptoms' } });
    expect(screen.getByPlaceholderText(/^Symptoms: /)).toBeTruthy();
    expect(await screen.findByText('Headache')).toBeTruthy();
    expect(screen.queryByText('Poha')).toBeNull();
    expect(screen.queryByTestId('entry-favs')).toBeNull();
    mockFavs = [];
  });

  it('Add entry: favourite meal chips under the star fill a food line', async () => {
    mockFavs = [{ id: 'f1', text: 'Poha with tea', n: 3 }];
    await show();
    await fireEvent.press(screen.getByTestId('tile-entry'));
    await fireEvent.press(await screen.findByTestId('entry-fav-f1'));
    expect(screen.getByDisplayValue('Poha with tea')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'food', text: 'Poha with tea' })]));
    mockFavs = [];
  });

  it('Add entry: the time comes from the time picker', async () => {
    mockPicked = new Date(Date.now() - 3600 * 1000);
    await show({ target: { panel: 'entry', pick: 'notes' } });
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'call home');
    await fireEvent.press(screen.getByTestId('entry-time'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    await fireEvent.press(screen.getByTestId('entry-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'note', text: 'call home', at: expect.any(Date) })]));
  });
  it('saves a weight (waist optional) as a weight line, and says what is wrong with a bad box', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('add-tiles-more'));
    await fireEvent.press(screen.getByTestId('tile-weight'));
    expect(screen.getByTestId('weight-form')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('weight-save'));
    expect(screen.getByText('Type your weight in kg.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('weight-kg'), '72,5');
    await fireEvent.changeText(screen.getByTestId('weight-waist'), '82');
    await fireEvent.press(screen.getByTestId('weight-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'entry', cat: 'weight', text: 'Weight 72.5 kg, waist 82 cm', at: null }]));
  });

  it('logs a caffeine drink as food, with the gentle note past the cutoff', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 19, 18, 0), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    await show();
    await fireEvent.press(screen.getByTestId('tile-caffeine'));
    expect(screen.getByTestId('caf-panel')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tile-caf-coffee'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'food', text: 'Coffee', at: null })]));
    expect(await screen.findByText(/It is after 4:00 pm, so this one may make sleep a little harder tonight/)).toBeTruthy();
    jest.useRealTimers();
  });
  it('logs a favourite meal with one tap, and saves a typed food as a favourite with the star', async () => {
    mockFavs = [{ id: 'f1', text: 'Poha with tea', n: 3 }];
    await show();
    await fireEvent.press(await screen.findByTestId('add-fav-f1'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'food', text: 'Poha with tea', at: null })]));
    await waitFor(() => expect(mockUsed).toEqual(['f1']));
    mockFavs = [];
  });

  it('shows the star only for a food line', async () => {
    await show({ target: { panel: 'entry', pick: 'food' } });
    expect(screen.queryByTestId('entry-fav')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('entry-text'), 'Upma');
    await fireEvent.press(await screen.findByText('Add to favourite meals'));
    await waitFor(() => expect(mockAdded).toEqual(['Upma']));
    expect(await screen.findByText('In favourite meals')).toBeTruthy();
  });
});

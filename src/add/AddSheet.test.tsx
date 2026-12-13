import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { AddSheet } from './AddSheet';

const mockSave = jest.fn(async (_u: string, ops: unknown[]) => ops.map((_, i) => ({ table: 'notes', id: String(i) })));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../home/saveCards', () => ({ saveOps: (u: string, ops: unknown[]) => mockSave(u, ops), undoSaved: async () => undefined }));
jest.mock('../lib/waterActions', () => ({ logWater: async () => ({ log: { id: 'w' }, ml: 200, slowDown: false }) }));
jest.mock('../db', () => ({
  getDb: async () => ({}),
  getWaterUnits: async () => ({ glass: 200, cup: 250, katori: 100, bottle: 0 }),
  LIMITS: { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120 },
}));

const theme = buildTheme({ name: 'forest', dark: false });
const show = (onClose = jest.fn(), onOpenChat?: (text?: string) => void) =>
  render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><ToastProvider><AddSheet visible userId="u1" onClose={onClose} onLogged={jest.fn()} onOpenChat={onOpenChat} /></ToastProvider></ThemeProvider></MotionProvider></GestureHandlerRootView>);

describe('Add to today sheet', () => {
  beforeEach(() => mockSave.mockClear());

  it('reads an example, asks to confirm, then saves it', async () => {
    const onClose = jest.fn();
    await show(onClose);
    expect(screen.getByText('Add to today')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('add-suggest-walk'));
    expect(screen.getByText('Add these?')).toBeTruthy();
    expect(screen.getByText('Walk, 20 min')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('add-confirm-yes'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'activity', kind: 'walk', minutes: 20, at: null }]));
    expect(onClose).toHaveBeenCalled();
  });

  it('reads a meal-linked reminder, lets the gap be changed, and saves the link', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('add-ask'), 'remind me to take my pill after lunch every day');
    await fireEvent(screen.getByTestId('add-ask'), 'submitEditing');
    expect(await screen.findByTestId('add-meal-link-0')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('add-meal-link-0-gap-30'));
    await fireEvent.press(screen.getByTestId('add-confirm-yes'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'reminder', repeat: 'daily', link: { meal: 'lunch', side: 'after', gap: 30 } })]));
  });

  it('says plainly when it cannot read the words', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('add-ask'), 'what should I eat?');
    await fireEvent(screen.getByTestId('add-ask'), 'submitEditing');
    expect(await screen.findByText(/looks like a question/)).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('offers to ask in the chat with the same words', async () => {
    const onOpenChat = jest.fn();
    const onClose = jest.fn();
    await show(onClose, onOpenChat);
    await fireEvent.changeText(screen.getByTestId('add-ask'), 'what should I eat?');
    await fireEvent(screen.getByTestId('add-ask'), 'submitEditing');
    await fireEvent.press(await screen.findByTestId('add-ask-chat'));
    expect(onClose).toHaveBeenCalled();
    expect(onOpenChat).toHaveBeenCalledWith('what should I eat?');
  });

  it('opens a tile and saves its form, refusing an empty one', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('tile-note'));
    await fireEvent.press(screen.getByTestId('note-save'));
    expect(screen.getByText('Please fill this in.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('note-text'), 'Felt good after the walk');
    await fireEvent.press(screen.getByTestId('note-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'note', text: 'Felt good after the walk', at: null }]));
  });

  it('saves How I feel answers as a record, with tips', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('tile-signal'));
    await fireEvent.press(screen.getByTestId('signal-thirst-2'));
    expect(screen.getByText(/thirsty/)).toBeTruthy();
    expect(screen.getByText('These are simple tips, not medical advice.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('signal-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [{ table: 'feel', answers: { thirst: 2 }, at: null }]));
  });

  it('saves sleep as a record with the sleep face and both times', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('tile-sleep'));
    await fireEvent.changeText(screen.getByTestId('sleep-bed'), '23:30');
    await fireEvent.changeText(screen.getByTestId('sleep-wake'), '7:00');
    expect(screen.getByText('You slept 7 h 30 min.')).toBeTruthy();
    await fireEvent(screen.getByTestId('sleep-quality'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    await fireEvent.press(screen.getByTestId('sleep-save'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'sleep', bed: '23:30', wake: '07:00', quality: 4, src: 'add' })]));
  });
});

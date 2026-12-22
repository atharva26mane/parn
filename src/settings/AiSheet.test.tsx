import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { getAiStarters, getAiTone } from '../ai/aiPrefs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { AiSheet, type CheckInSwitch } from './AiSheet';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = (over: Partial<React.ComponentProps<typeof AiSheet>> = {}) => {
  const checkIns: CheckInSwitch[] = [{ key: 'ciOn', title: 'Check-in cards', sub: 'Quick cards', on: true, onChange: jest.fn() }];
  return render(
    <GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}>
      <AiSheet visible onClose={jest.fn()} userId="u1" email="asha@example.com" aiOn={false} onToggleAi={jest.fn()} checkIns={checkIns} {...over} />
    </ThemeProvider></MotionProvider></GestureHandlerRootView>,
  );
};

beforeEach(async () => { mockDb = await createTestDb(); });

describe('AI settings page', () => {
  it('saves the personality and the starter ideas switch', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('ai-tone-coach'));
    await waitFor(async () => expect(await getAiTone(mockDb, 'u1')).toBe('coach'));
    await fireEvent.press(screen.getByRole('switch', { name: 'Starter ideas' }));
    await waitFor(async () => expect(await getAiStarters(mockDb, 'u1')).toBe(false));
  });

  it('shows the empty memory line padded inside its card, not against the card edge', async () => {
    await show();
    const empty = await screen.findByTestId('ai-memory-empty');
    expect(empty).toHaveTextContent(/Nothing yet/);
    expect(StyleSheet.flatten(empty.props.style)).toMatchObject({ paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 });
  });

  it('shows the check-in switches it is given', async () => {
    await show();
    expect(screen.getByTestId('ai-ciOn')).toHaveTextContent(/Check-in cards/);
  });

  it('checks AI access: no call while AI is off', async () => {
    const invoke = jest.fn();
    await show({ invoke });
    await fireEvent.press(screen.getByTestId('ai-check'));
    await waitFor(() => expect(screen.getByTestId('ai-diag')).toHaveTextContent(/AI help is off on this phone/));
    expect(screen.getByTestId('ai-diag')).toHaveTextContent(/Signed in as asha@example.com/);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('checks AI access with one tiny real call when AI is on', async () => {
    const invoke = jest.fn(async () => ({ data: { text: 'ok' }, error: null }));
    await show({ invoke, aiOn: true });
    await fireEvent.press(screen.getByTestId('ai-check'));
    await waitFor(() => expect(screen.getByTestId('ai-diag')).toHaveTextContent(/AI call worked/));
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('says why the call failed', async () => {
    const invoke = jest.fn(async () => ({ data: { why: 'busy' }, error: null }));
    await show({ invoke, aiOn: true });
    await fireEvent.press(screen.getByTestId('ai-check'));
    await waitFor(() => expect(screen.getByTestId('ai-diag')).toHaveTextContent(/AI call failed: The AI is busy/));
  });
});

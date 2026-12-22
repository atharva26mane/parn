import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { ChatCards } from './ChatCards';
import type { CleanPlan } from '../dln/plans/plans';
import type { Proposal } from './turn';

const theme = buildTheme({ name: 'forest', dark: false });
const show = async (proposals: Proposal[], over: Partial<React.ComponentProps<typeof ChatCards>> = {}) => {
  const props = { onAdd: jest.fn(), onSkip: jest.fn(), onLink: jest.fn(), onEdit: jest.fn(), onCups: jest.fn(), onTomorrow: jest.fn(), onUndo: jest.fn(), ...over };
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <ChatCards msgId={1} proposals={proposals} goalMl={2500} {...props} />
      </ThemeProvider>
    </MotionProvider>,
  );
  return props;
};

describe('chat cards', () => {
  it('shows a drink card with a cups stepper that changes the words, 1 to 9 cups', async () => {
    const p = await show([{ kind: 'save', op: { table: 'food', meal: 'breakfast', text: '2 cups coffee', at: null }, status: 'pending' }]);
    expect(screen.getByText('Coffee')).toBeTruthy();
    expect(screen.getByText('2 cups')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More cups'));
    expect(p.onCups).toHaveBeenCalledWith({ msg: 1, card: 0 }, '3 cups coffee');
    await fireEvent.press(screen.getByLabelText('Less cups'));
    expect(p.onCups).toHaveBeenLastCalledWith({ msg: 1, card: 0 }, '1 cup coffee');
    expect(p.onAdd).not.toHaveBeenCalled();
  });

  it('asks to set a one-time reminder for tomorrow once its time today has gone', async () => {
    const h = new Date().getHours();
    const time = h >= 5 ? '04:30' : h === 4 ? '04:00' : '00:00';
    const p = await show([{ kind: 'save', op: { table: 'reminder', title: 'Call mum', time, repeat: 'once' }, status: 'pending' }]);
    expect(screen.getByText('Today has passed: set for tomorrow?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Set for tomorrow'));
    expect(p.onTomorrow).toHaveBeenCalledWith({ msg: 1, card: 0 });
    expect(p.onAdd).not.toHaveBeenCalled();
  });

  it('does not ask once the card is set for tomorrow, and says tomorrow', async () => {
    await show([{ kind: 'save', op: { table: 'reminder', title: 'Call mum', time: '00:00', repeat: 'once' }, status: 'pending', tomorrow: true }]);
    expect(screen.queryByText('Set for tomorrow')).toBeNull();
    expect(screen.getByText(/Reminder · tomorrow/)).toBeTruthy();
  });

  it('shows a plan card with its steps, at most 9', async () => {
    const plan: CleanPlan = { title: 'Sleep earlier', why: '', how: '', due: '', replaces: '', steps: Array.from({ length: 10 }, (_, i) => ({ text: `Step ${i + 1}`, due: '' })) } as CleanPlan;
    await show([{ kind: 'save', op: { table: 'plan', plan }, status: 'pending' }]);
    expect(screen.getByTestId('chat-plan-steps')).toBeTruthy();
    expect(screen.getByText('Step 9')).toBeTruthy();
    expect(screen.queryByText('Step 10')).toBeNull();
  });

  it('shows Undo and the countdown line on a card saved moments ago', async () => {
    const p = await show([{ kind: 'save', op: { table: 'water', ml: 250, at: null }, status: 'added' }], { undo: { until: Date.now() + 5000, marks: [{ msg: 1, card: 0 }] } });
    expect(screen.getByTestId('chat-undo-line')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chat-undo-1-0'));
    expect(p.onUndo).toHaveBeenCalled();
  });

  it('heads several cards with how many things there are to save', async () => {
    await show([
      { kind: 'save', op: { table: 'water', ml: 250, at: null }, status: 'pending' },
      { kind: 'save', op: { table: 'note', text: 'felt fine', at: null }, status: 'pending' },
    ]);
    expect(screen.getByText('2 things to save')).toBeTruthy();
    expect(screen.getByText('Add all (2)')).toBeTruthy();
  });
});

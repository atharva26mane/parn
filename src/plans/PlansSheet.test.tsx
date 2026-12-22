import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { listPlans, planTodos, savePlans } from '../db/plans';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { PlansSheet } from './PlansSheet';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });

const show = () => render(
  <GestureHandlerRootView>
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>
          <PlansSheet visible userId="u" onClose={jest.fn()} />
        </ToastProvider>
      </ThemeProvider>
    </MotionProvider>
  </GestureHandlerRootView>,
);

it('makes a plan, adds steps, sends one to the to-dos, ticks the rest and deletes it with two taps', async () => {
  mockDb = await createTestDb();
  await show();
  expect(await screen.findByText('No plans yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Write my own'));
  await fireEvent.press(screen.getByTestId('plans-create'));
  expect(screen.getByText('Give the plan a name')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('plans-name'), 'Gain 3 kg');
  await fireEvent.press(screen.getByTestId('plans-create'));
  expect(await screen.findByText('No steps yet. Add the first small step.')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('plan-new-step'), 'Buy oats');
  await fireEvent.press(screen.getByTestId('plan-add-step'));
  expect(await screen.findByText('Buy oats')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('plan-new-step'), 'Eat 5 meals');
  await fireEvent.press(screen.getByTestId('plan-add-step'));
  expect(await screen.findByText('0 of 2 steps done')).toBeTruthy();

  const [plan] = await listPlans(mockDb, 'u');
  const [s1, s2] = plan.steps;
  await fireEvent.press(screen.getByTestId(`plan-todo-${s1.id}`));
  expect(await screen.findByText('In to-dos')).toBeTruthy();
  expect(await planTodos(mockDb, 'u')).toHaveLength(1);
  await fireEvent.press(screen.getByTestId(`plan-tick-${s1.id}`));
  await fireEvent.press(await screen.findByTestId(`plan-tick-${s2.id}`));
  expect(await screen.findByText('Plan complete. Well done')).toBeTruthy();
  expect(screen.getByText('2 of 2 steps done')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('plan-delete'));
  expect(screen.getByText('Tap again to delete')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('plan-delete'));
  await waitFor(async () => expect(await listPlans(mockDb, 'u')).toEqual([]));
});

it('starts a plan with the AI from the empty list', async () => {
  mockDb = await createTestDb();
  const chat = jest.fn();
  const close = jest.fn();
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <ToastProvider>
            <PlansSheet visible userId="u" onClose={close} onOpenChat={chat} />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
  await fireEvent.press(await screen.findByText('Start with AI'));
  expect(chat).toHaveBeenCalledWith('Help me make a plan for a big goal.');
  expect(close).toHaveBeenCalled();
});

it('puts Plan with AI and Write my own side by side, and opens a plan with Plan and Back in its header', async () => {
  mockDb = await createTestDb();
  await savePlans(mockDb, 'u', [{ id: 'p1', title: 'Gain 3 kg', why: 'To feel strong', how: 'Eat more often', due: '', created: 1, doneAt: 0, steps: [{ id: 's1', text: 'Buy oats', done: false, due: '', todoId: '' }] }]);
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <PlansSheet visible userId="u" onClose={jest.fn()} onOpenChat={jest.fn()} />
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
  expect(await screen.findByText('Plan with AI')).toBeTruthy();
  expect(screen.getByText('Write my own')).toBeTruthy();
  expect(screen.getByText('To feel strong')).toBeTruthy();
  expect(screen.getByText('0 of 1 steps · Next: Buy oats')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('plan-p1'));
  expect(await screen.findByText('Plan')).toBeTruthy();
  expect(screen.getByText('How to achieve it')).toBeTruthy();
  expect(screen.getByText('Adjust with AI')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('plan-back'));
  expect(await screen.findByText('Plans')).toBeTruthy();
});

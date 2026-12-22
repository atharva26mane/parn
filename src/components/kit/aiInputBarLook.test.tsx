// The chat bar's buttons follow Daily Log Next's .r2-bar: with a microphone and nothing typed, only the microphone.
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { AIInputBar } from '.';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = async (ui: ReactElement) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

test('with a microphone, Send shows only once there are words', async () => {
  await show(<AIInputBar onSend={jest.fn()} onMic={jest.fn()} testID="box" />);
  expect(screen.getByLabelText('kit.speak')).toBeTruthy();
  expect(screen.queryByLabelText('kit.send')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('box'), 'water 300');
  expect(screen.getByLabelText('kit.send')).toBeTruthy();
  expect(screen.getByLabelText('kit.speak')).toBeTruthy();
});

test('without a microphone, or when an empty send opens something, Send always shows', async () => {
  await show(<><AIInputBar onSend={jest.fn()} testID="a" /><AIInputBar onSend={jest.fn()} onMic={jest.fn()} onEmptySend={jest.fn()} testID="b" /></>);
  expect(screen.getAllByLabelText('kit.send')).toHaveLength(2);
});

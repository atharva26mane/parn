import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AddTodoSheet } from './AddTodoSheet';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./ui/Button', () => { const { Pressable, Text } = require('react-native'); return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/Chip', () => { const { Pressable, Text } = require('react-native'); return { Chip: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/TextField', () => { const { TextInput } = require('react-native'); return { TextField: ({ label, error, ...rest }: { label: string; error?: string }) => <TextInput accessibilityLabel={label} accessibilityHint={error} {...rest} /> }; });
jest.mock('./ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: jest.fn() }));
const mockAddTodo = jest.fn();
jest.mock('../db', () => ({
  getDb: async () => ({}),
  addTodo: (...args: unknown[]) => mockAddTodo(...args),
  LIMITS: { todo: 120 },
  DailyLogError: Error,
}));
jest.mock('../theme', () => ({ useTheme: () => ({ colors: { text: '#000', muted: '#666' }, font: () => 16 }) }));

describe('AddTodoSheet', () => {
  beforeEach(() => mockAddTodo.mockReset());
  it('saves the title with the chosen day and closes', async () => {
    mockAddTodo.mockResolvedValue({});
    const onClose = jest.fn();
    const { getByLabelText } = await render(<AddTodoSheet visible userId="u1" onClose={onClose} />);
    await fireEvent.changeText(getByLabelText('todo.what'), 'Pay bill');
    await fireEvent.press(getByLabelText('todo.tomorrow'));
    await fireEvent.press(getByLabelText('todo.save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockAddTodo).toHaveBeenCalledWith({}, 'u1', { title: 'Pay bill', due: 'tomorrow' });
  });
});

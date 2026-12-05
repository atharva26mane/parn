import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AddFoodSheet } from './AddFoodSheet';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { text?: string }) => (o?.text ? `${key}:${o.text}` : key) }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./ui/Button', () => { const { Pressable, Text } = require('react-native'); return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/Chip', () => { const { Pressable, Text } = require('react-native'); return { Chip: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/TextField', () => { const { TextInput } = require('react-native'); return { TextField: ({ label, error, ...rest }: { label: string; error?: string }) => <TextInput accessibilityLabel={label} {...rest} /> }; });
jest.mock('./ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: jest.fn() }));
const mockAddFood = jest.fn();
jest.mock('../db', () => ({
  getDb: async () => ({}),
  addFood: (...args: unknown[]) => mockAddFood(...args),
  listPresets: async () => [{ id: 'p1', text: 'Poha', meal: 'breakfast' }],
  removePreset: jest.fn(),
  MEALS: ['breakfast', 'lunch', 'dinner', 'snack'],
  LIMITS: { food: 500 },
  DailyLogError: Error,
}));
jest.mock('../theme', () => ({ useTheme: () => ({ colors: { text: '#000', muted: '#666', border: '#ccc', surface: '#fff' }, radius: { pill: 999 }, font: () => 16 }) }));

describe('AddFoodSheet', () => {
  beforeEach(() => mockAddFood.mockReset().mockResolvedValue({}));

  it('logs a saved food with one tap, using the chosen meal', async () => {
    const onClose = jest.fn();
    const { findByLabelText, getByLabelText } = await render(<AddFoodSheet visible userId="u1" onClose={onClose} />);
    await fireEvent.press(getByLabelText('food.dinner'));
    await fireEvent.press(await findByLabelText('food.presetLabel:Poha'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockAddFood).toHaveBeenCalledWith({}, 'u1', { meal: 'dinner', late: false, text: 'Poha' });
  });

  it('logs typed text with the Late option', async () => {
    const { getByLabelText } = await render(<AddFoodSheet visible userId="u1" onClose={() => {}} />);
    await fireEvent.press(getByLabelText('food.late'));
    await fireEvent.changeText(getByLabelText('food.what'), 'Khichdi');
    await fireEvent.press(getByLabelText('food.save'));
    await waitFor(() => expect(mockAddFood).toHaveBeenCalledWith({}, 'u1', expect.objectContaining({ late: true, text: 'Khichdi' })));
  });
});

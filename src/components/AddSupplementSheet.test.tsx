import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AddSupplementSheet } from './AddSupplementSheet';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { text?: string }) => (o?.text ? `${key}:${o.text}` : key) }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./FoodModeChips', () => ({ FoodModeChips: () => null }));
jest.mock('./ui/Button', () => { const { Pressable, Text } = require('react-native'); return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/TextField', () => { const { TextInput } = require('react-native'); return { TextField: ({ label, error, ...rest }: { label: string; error?: string }) => <TextInput accessibilityLabel={label} {...rest} /> }; });
jest.mock('./ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: jest.fn() }));
const mockAdd = jest.fn();
jest.mock('../db', () => ({
  getDb: async () => ({}),
  addSupplement: (...a: unknown[]) => mockAdd(...a),
  listPresets: async () => [{ id: 'p1', text: 'Vitamin D', dose: '1 tablet' }],
  removePreset: jest.fn(),
  LIMITS: { supplementName: 80, dose: 40 },
  DailyLogError: Error,
}));
jest.mock('../theme', () => ({ useTheme: () => ({ colors: { text: '#000', muted: '#666', border: '#ccc', surface: '#fff' }, radius: { pill: 999 }, font: () => 16 }) }));

describe('AddSupplementSheet', () => {
  beforeEach(() => mockAdd.mockReset().mockResolvedValue({}));
  it('one tap logs a saved supplement with its dose', async () => {
    const onClose = jest.fn();
    const { findByLabelText } = await render(<AddSupplementSheet visible userId="u1" onClose={onClose} onSwitch={() => {}} />);
    await fireEvent.press(await findByLabelText('supplement.presetLabel:Vitamin D · 1 tablet'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockAdd).toHaveBeenCalledWith({}, 'u1', { name: 'Vitamin D', dose: '1 tablet' });
  });
});

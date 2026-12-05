import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { MealCheckInSheet } from './MealCheckInSheet';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./ui/Button', () => { const { Pressable, Text } = require('react-native'); return { Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/Chip', () => { const { Pressable, Text } = require('react-native'); return { Chip: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/TextField', () => { const { TextInput } = require('react-native'); return { TextField: ({ label, error, ...rest }: { label: string; error?: string }) => <TextInput accessibilityLabel={label} {...rest} /> }; });
jest.mock('./ui/FacesRow', () => { const { Pressable } = require('react-native'); return { faceToScore: (i: number) => [0, 2, 5, 8, 10][i], FacesRow: ({ labels, onChange }: { labels: string[]; onChange: (i: number) => void }) => labels.map((l, i) => <Pressable key={l} accessibilityLabel={l} onPress={() => onChange(i)} />) }; });
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: jest.fn() }));
const mockAddFood = jest.fn();
const mockLogWater = jest.fn();
jest.mock('../lib/waterActions', () => ({ logWater: (...a: unknown[]) => mockLogWater(...a) }));
jest.mock('../db', () => ({
  getDb: async () => ({}),
  addFood: (...a: unknown[]) => mockAddFood(...a),
  getWaterUnits: async () => ({ glass: 250 }),
  listPresets: async () => [],
  LIMITS: { food: 500 },
}));
jest.mock('../theme', () => ({ useTheme: () => ({ colors: { text: '#000', muted: '#666' }, font: () => 16 }) }));

describe('MealCheckInSheet', () => {
  beforeEach(() => { mockAddFood.mockReset().mockResolvedValue({}); mockLogWater.mockReset().mockResolvedValue({ ml: 250 }); });

  it('saves food with fullness and logs a glass of water through the water code', async () => {
    const onClose = jest.fn();
    const { getByLabelText } = await render(<MealCheckInSheet meal="lunch" userId="u1" onClose={onClose} onLogged={() => {}} />);
    await fireEvent.changeText(getByLabelText('food.what'), 'Dal rice');
    await fireEvent.press(getByLabelText('meal.f2'));
    await fireEvent.press(getByLabelText('meal.glass'));
    await fireEvent.press(getByLabelText('meal.done'));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(false));
    expect(mockAddFood).toHaveBeenCalledWith({}, 'u1', { meal: 'lunch', text: 'Dal rice', fullness: 5 });
    expect(mockLogWater).toHaveBeenCalledWith('u1', 250);
  });

  it('Skip closes without saving', async () => {
    const onClose = jest.fn();
    const { getByLabelText } = await render(<MealCheckInSheet meal="dinner" userId="u1" onClose={onClose} onLogged={() => {}} />);
    await fireEvent.press(getByLabelText('meal.skip'));
    expect(onClose).toHaveBeenCalledWith(true);
    expect(mockAddFood).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AddWaterSheet } from './AddWaterSheet';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { ml?: number; name?: string }) => (o?.ml !== undefined ? `${key}:${o.ml}` : key) }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./ui/Button', () => { const { Pressable, Text } = require('react-native'); return { Button: ({ label, accessibilityLabel, onPress, disabled }: { label: string; accessibilityLabel?: string; onPress: () => void; disabled?: boolean }) => <Pressable accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: !!disabled }} onPress={disabled ? undefined : onPress}><Text>{label}</Text></Pressable> }; });
jest.mock('./ui/Chip', () => { const { Pressable, Text } = require('react-native'); return { Chip: ({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) => <Pressable accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}><Text>{label}</Text></Pressable> }; });
const mockLogWater = jest.fn();
jest.mock('../lib/waterActions', () => ({ logWater: (...a: unknown[]) => mockLogWater(...a) }));
jest.mock('../db', () => ({ getDb: async () => ({}), getWaterUnits: async () => ({ glass: 250, cup: 200, katori: 150 }) }));
jest.mock('../theme', () => ({ useTheme: () => ({ colors: { text: '#000', muted: '#666', border: '#ccc', surface: '#fff', primary: '#06f', primarySoft: '#eef', error: '#a00' }, radius: { md: 16 }, font: () => 16 }) }));

describe('AddWaterSheet', () => {
  beforeEach(() => mockLogWater.mockReset().mockResolvedValue({ ml: 300 }));

  it('steps by 50 ml and logs the chosen amount', async () => {
    const onLogged = jest.fn();
    const { getByLabelText, findByText } = await render(<AddWaterSheet visible userId="u1" onClose={() => {}} onLogged={onLogged} />);
    await findByText('water.sheet.amount:250');
    await fireEvent.press(getByLabelText('water.sheet.more'));
    await findByText('water.sheet.amount:300');
    await fireEvent.press(getByLabelText('water.sheet.add, 300 ml'));
    await waitFor(() => expect(onLogged).toHaveBeenCalled());
    expect(mockLogWater).toHaveBeenCalledWith('u1', 300, undefined);
  });

  it('never goes below 50 ml', async () => {
    const { getByLabelText, findByText } = await render(<AddWaterSheet visible userId="u1" onClose={() => {}} onLogged={() => {}} />);
    await findByText('water.sheet.amount:250');
    for (let i = 0; i < 8; i++) await fireEvent.press(getByLabelText('water.sheet.less'));
    await findByText('water.sheet.amount:50');
  });
});

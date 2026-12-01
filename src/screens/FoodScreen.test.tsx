import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FoodScreen } from './FoodScreen';

const mockLogFood = jest.fn();
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../theme', () => ({
  useTheme: () => ({
    colors: { background: '#fff', surface: '#fff', text: '#000', muted: '#666', border: '#ccc', primary: '#060', onPrimary: '#fff', success: '#060', warning: '#a50', offline: '#555' },
    radius: { sm: 8, md: 12, pill: 999 },
    touchTarget: 48,
    font: () => 16,
  }),
}));
jest.mock('../db/expoDb', () => ({ getDb: async () => ({}) }));
jest.mock('../db/presets', () => ({
  listPresets: async () => [{ id: 'p1', text: 'Poha', dose: null, meal: 'breakfast' }],
}));
jest.mock('../lib/dailyActions', () => ({
  logFood: (...a: unknown[]) => mockLogFood(...a),
  removeSavedPreset: async () => undefined,
  acceptTap: () => true,
}));

beforeEach(() => mockLogFood.mockReset());
afterEach(async () => { await cleanup(); });

describe('FoodScreen', () => {
  it('shows a plain message, not a raw error, when saving fails', async () => {
    mockLogFood.mockRejectedValue(new Error('SQLITE_ERROR: raw'));
    await render(<FoodScreen userId="u" onBack={() => undefined} onClose={() => undefined} onSaved={() => undefined} />);
    await fireEvent.changeText(screen.getByLabelText('food.textLabel'), 'rice');
    await fireEvent.press(screen.getByLabelText('food.save'));
    await waitFor(() => expect(screen.getByText('log.errors.saveFailed')).toBeTruthy());
    expect(screen.queryByText(/SQLITE/)).toBeNull();
  });

  it('a preset chip logs in one tap and closes', async () => {
    mockLogFood.mockResolvedValue({ kind: 'food', id: 'x' });
    const onClose = jest.fn();
    const onSaved = jest.fn();
    await render(<FoodScreen userId="u" onBack={() => undefined} onClose={onClose} onSaved={onSaved} />);
    await fireEvent.press(await screen.findByLabelText('log.presetLabel'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ kind: 'food', id: 'x' }));
    expect(mockLogFood).toHaveBeenCalledWith('u', expect.objectContaining({ text: 'Poha' }));
    expect(onClose).toHaveBeenCalled();
  });
});

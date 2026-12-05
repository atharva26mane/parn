import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AiChatScreen } from './AiChatScreen';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
const mockSettings = new Map<string, string>();
jest.mock('../db', () => ({
  getDb: async () => ({}),
  getSetting: async (_db: unknown, key: string) => mockSettings.get(key) ?? null,
  setSetting: async (_db: unknown, key: string, value: string) => { mockSettings.set(key, value); },
}));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: require('react-native').View, createAnimatedComponent: (c: unknown) => c }, useSharedValue: (v: number) => ({ value: v, set() {} }), useAnimatedStyle: () => ({}), withTiming: (v: number) => v, useReducedMotion: () => false, Easing: { bezier: () => undefined } }));
jest.mock('../theme', () => ({
  useMotionEnabled: () => false,
  motion: { fast: 120 },
  useTheme: () => ({ colors: { background: '#fff', surface: '#fff', text: '#000', muted: '#666', border: '#ccc', primary: '#06f', onPrimary: '#fff', primaryDark: '#04a', primarySoft: '#eef', error: '#a00' }, radius: { md: 16, lg: 20, pill: 999 }, spacing: { md: 16 }, font: () => 16 }),
}));

describe('AI chat', () => {
  beforeEach(() => mockSettings.clear());

  it('asks for consent before anything can be sent', async () => {
    const { findByText, getByLabelText } = await render(<AiChatScreen visible userId="u1" language="en" onClose={() => {}} />);
    await findByText('ai.consentTitle');
    expect(getByLabelText('ai.inputLabel').props.editable).toBe(false);
  });

  it('applies a proposal only after Yes', async () => {
    mockSettings.set('ai.consent:u1', 'yes');
    const apply = jest.fn();
    const service = { send: async () => ({ text: 'ok', proposal: { id: 'p1', summaryKey: 'ai.proposal.moveSip', params: { time: '16:00' } } }) };
    const { findByLabelText, findByText, getByLabelText } = await render(<AiChatScreen visible userId="u1" language="en" onClose={() => {}} service={service} onApplyProposal={apply} />);
    await waitFor(() => expect(getByLabelText('ai.inputLabel').props.editable).toBe(true));
    await fireEvent.changeText(getByLabelText('ai.inputLabel'), 'move my sip');
    await fireEvent.press(await findByLabelText('ai.send'));
    await findByText('ai.proposal.moveSip');
    expect(apply).not.toHaveBeenCalled();
    await fireEvent.press(await findByLabelText('ai.yes'));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });
});

import { fireEvent, render } from '@testing-library/react-native';
import { PlusMenu } from './PlusMenu';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./ui/BottomSheet', () => ({ BottomSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../icons', () => ({ Icon: () => null }));
jest.mock('../theme', () => ({
  useTheme: () => ({ colors: { text: '#000', muted: '#666', primarySoft: '#eef', primaryDark: '#00a' }, radius: { lg: 20 }, font: () => 16 }),
}));

describe('PlusMenu', () => {
  it('opens only the tiles that are available and disables the rest', async () => {
    const onPick = jest.fn();
    const { getByLabelText, getAllByLabelText } = await render(<PlusMenu visible onClose={() => {}} available={['water']} onPick={onPick} />);
    await fireEvent.press(getByLabelText('add.menu.tileLabel'));
    expect(onPick).toHaveBeenCalledWith('water');
    expect(getAllByLabelText('add.menu.tileSoonLabel')).toHaveLength(5);
  });
});

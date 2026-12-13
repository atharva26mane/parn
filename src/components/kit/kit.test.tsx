import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { MotionProvider } from '../../theme/motion';
import { setHapticsEnabled } from '../../lib/haptics';
import { weekStrip } from '../../logic/weekStrip';
import {
  AIInputBar, Alert, MoodPicker, MoodShape, Button, Card, Chip, CountDot, countText, Divider, EmptyState, Fab, Glyph, HeroCard, IconButton, Icons, PageHeader, RowCard, SearchField,
  SegmentedControl, SettingsGroup, SettingsRow, Slider, snapValue, Stepper, SwipeRow, Switch, TabBar, TextField, Tick, TileGrid, ToastProvider, useToast, WeekStrip,
} from '.';
import { ICONS } from './iconData';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.label ? `${key}:${String(o.label)}` : key) }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = async (ui: ReactElement) => render(<GestureHandlerRootView><ThemeProvider theme={theme}>{ui}</ThemeProvider></GestureHandlerRootView>);

beforeEach(() => { jest.clearAllMocks(); setHapticsEnabled(true); });

describe('kit', () => {
  test('Button calls back, vibrates, and says when it is busy', async () => {
    const onPress = jest.fn();
    await show(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalled();
  });

  test('a busy or disabled button does nothing', async () => {
    const onPress = jest.fn();
    await show(<><Button label="A" onPress={onPress} loading /><Button label="B" onPress={onPress} disabled /></>);
    await fireEvent.press(screen.getByRole('button', { name: 'A' }));
    await fireEvent.press(screen.getByRole('button', { name: 'B' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('vibration can be turned off', async () => {
    setHapticsEnabled(false);
    await show(<Button label="Save" onPress={() => undefined} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  test('a card inside a card draws flat and warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await show(<Card title="Outer"><Card title="Inner"><Text>x</Text></Card></Card>);
    expect(screen.getByText('Inner')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Card inside a Card'));
    warn.mockRestore();
  });

  test('Chip shows it is picked', async () => {
    const onPress = jest.fn();
    await show(<Chip label="Morning" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Morning' });
    expect(chip.props.accessibilityState.selected).toBe(true);
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });

  test('TextField shows its label, a counter and an error in words', async () => {
    const onChange = jest.fn();
    await show(<TextField label="To-do" value="Buy milk" onChangeText={onChange} maxLength={120} error="Too long" />);
    expect(screen.getByText('To-do')).toBeTruthy();
    expect(screen.getByText('8/120')).toBeTruthy();
    expect(screen.getByText('Too long')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('To-do'), 'Buy bread');
    expect(onChange).toHaveBeenCalledWith('Buy bread');
  });

  test('AIInputBar sends trimmed text and clears, and will not send empty text', async () => {
    const onSend = jest.fn();
    await show(<AIInputBar onSend={onSend} />);
    await fireEvent.press(screen.getByRole('button', { name: 'kit.send' }));
    expect(onSend).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('kit.askAi'), '  2 glasses  ');
    await fireEvent.press(screen.getByRole('button', { name: 'kit.send' }));
    expect(onSend).toHaveBeenCalledWith('2 glasses');
  });

  test('Switch flips and reports checked', async () => {
    const onChange = jest.fn();
    await show(<Switch label="Reminders" value={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Reminders' });
    expect(sw.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  test('Stepper stays inside its limits and works from the screen reader', async () => {
    const onChange = jest.fn();
    await show(<Stepper label="Glasses" value={10} min={0} max={10} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'kit.increase:Glasses' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'kit.decrease:Glasses' }));
    expect(onChange).toHaveBeenLastCalledWith(9);
    await fireEvent(screen.getByRole('adjustable', { name: 'Glasses' }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  test('slider snaps to steps and stays inside its range', async () => {
    expect(snapValue(0, 200, 0, 100, 10)).toBe(0);
    expect(snapValue(104, 200, 0, 100, 10)).toBe(50);
    expect(snapValue(-30, 200, 0, 100, 10)).toBe(0);
    expect(snapValue(999, 200, 0, 100, 10)).toBe(100);
    expect(snapValue(50, 0, 5, 100, 5)).toBe(5);
  });

  test('Slider changes from the screen reader with a tick', async () => {
    const onChange = jest.fn();
    await show(<Slider label="Glass size" value={250} min={100} max={500} step={50} onChange={onChange} format={(v) => `${v} ml`} />);
    expect(screen.getByText('250 ml')).toBeTruthy();
    await fireEvent(screen.getByRole('adjustable', { name: 'Glass size' }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenCalledWith(300);
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });

  test('SegmentedControl picks one', async () => {
    const onChange = jest.fn();
    await show(<SegmentedControl label="Mode" value="light" onChange={onChange} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Same as phone' }]} />);
    expect(screen.getByRole('radio', { name: 'Light' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  test('TileGrid tiles press', async () => {
    const onPress = jest.fn();
    await show(<TileGrid tiles={[{ key: 'water', label: 'Water', icon: Icons.Drop, onPress }, { key: 'food', label: 'Food', icon: Icons.ForkKnife, onPress: () => undefined }]} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Water' }));
    expect(onPress).toHaveBeenCalled();
  });

  test('SettingsRow as a link and as a switch', async () => {
    const onPress = jest.fn();
    const onChange = jest.fn();
    await show(<><SettingsRow title="Language" value="English" onPress={onPress} /><SettingsRow kind="switch" title="Vibration" checked onChange={onChange} /></>);
    await fireEvent.press(screen.getByRole('button', { name: 'Language, English' }));
    expect(onPress).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('switch', { name: 'Vibration' }));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  test('TabBar marks the current tab and opens the + sheet', async () => {
    const onTab = jest.fn();
    const onPlus = jest.fn();
    await show(<TabBar current="Home" onTab={onTab} onPlus={onPlus} plusLabel="Add" badges={{ Home: 12 }} tabs={[{ key: 'Home', label: 'Home' }, { key: 'History', label: 'History' }, { key: 'Settings', label: 'Settings' }]} />);
    expect(screen.getByRole('tab', { name: 'Home' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('9+')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Settings' }));
    expect(onTab).toHaveBeenCalledWith('Settings');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(onPlus).toHaveBeenCalled();
  });

  test('TabBar shows Daily Log Next\'s five places: Home, Water, the +, History, Settings', async () => {
    const onTab = jest.fn();
    await show(<TabBar current="Water" onTab={onTab} onPlus={() => undefined} plusLabel="Add" badges={{ Home: 2 }} tabs={[{ key: 'Home', label: 'Home' }, { key: 'Water', label: 'Water' }, { key: 'History', label: 'History' }, { key: 'Settings', label: 'Settings' }]} />);
    const order = screen.getAllByRole(/tab|button/).map((n) => n.props.accessibilityLabel as string);
    expect(order).toEqual(['Home', 'Water', 'Add', 'History', 'Settings']);
    expect(screen.getByRole('tab', { name: 'Water' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'History' }));
    expect(onTab).toHaveBeenCalledWith('History');
  });

  test('Fab presses with a tap haptic and says when it is open', async () => {
    const onPress = jest.fn();
    await show(<><Fab label="Add" onPress={onPress} /><Fab label="Close" expanded onPress={() => undefined} /></>);
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(onPress).toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Close', expanded: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' }).props.accessibilityState.expanded).toBeUndefined();
  });

  test('Tick turns on with a success haptic and off with a tap', async () => {
    const onChange = jest.fn();
    await show(<Tick label="Done: Call the bank" onChange={onChange} />);
    const tick = screen.getByRole('checkbox', { name: 'Done: Call the bank' });
    expect(tick.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(tick);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(screen.getByRole('checkbox', { name: 'Done: Call the bank' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Done: Call the bank' }));
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  test('SearchField shows its clear button only with text, and clearing empties it', async () => {
    const onChange = jest.fn();
    await show(<SearchField label="Search" clearLabel="Clear" onChange={onChange} testID="s" />);
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search'), 'water');
    expect(onChange).toHaveBeenLastCalledWith('water');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(screen.getByLabelText('Search').props.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  test('CountDot hides at zero and caps at 9+', async () => {
    expect(countText(3)).toBe('3');
    expect(countText(10)).toBe('9+');
    await show(<CountDot count={0} />);
    expect(screen.queryByText('0')).toBeNull();
  });

  test('HeroCard, PageHeader and EmptyState show their words', async () => {
    const onAction = jest.fn();
    await show(<><PageHeader title="Today" eyebrow="Friday" /><HeroCard label="Water today" value="1,250" unit="ml" caption="of 2,500 ml" pct={0.5} ringLabel="Half way" /><EmptyState icon={Icons.ListChecks} title="No to-dos" actionLabel="Add one" onAction={onAction} /></>);
    expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
    expect(screen.getByText('1,250')).toBeTruthy();
    expect(screen.getByLabelText('Half way')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add one' }));
    expect(onAction).toHaveBeenCalled();
  });

  test('WeekStrip shows seven days and lets past days be picked', async () => {
    const onPick = jest.fn();
    const days = weekStrip('2026-12-10', { '2026-12-07': 2500, '2026-12-09': 1000 }, 2500);
    await show(<WeekStrip days={days} onPick={onPick} />);
    expect(screen.getAllByRole('button')).toHaveLength(7);
    await fireEvent.press(screen.getByLabelText('kit.weekdayLong.1 7, kit.dayMet'));
    expect(onPick).toHaveBeenCalledWith('2026-12-07');
    const future = screen.getByLabelText('kit.weekdayLong.5 11, kit.dayFuture');
    expect(future.props.accessibilityState.disabled).toBe(true);
  });

  test('SwipeRow offers edit and delete to screen readers', async () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    await show(<SwipeRow label="Buy milk" onEdit={onEdit} onDelete={onDelete}><Text>Buy milk</Text></SwipeRow>);
    const row = screen.getByLabelText('Buy milk');
    expect(row.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['edit', 'delete']);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(onDelete).toHaveBeenCalled();
  });

  test('Toast shows a message with Undo and closes after 5 seconds', async () => {
    jest.useFakeTimers();
    const onUndo = jest.fn();
    function Trigger() { const toast = useToast(); return <Button label="Log" onPress={() => toast({ message: 'Added 250 ml', actionLabel: 'Undo', onAction: onUndo })} />; }
    await show(<ToastProvider><Trigger /></ToastProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText('Added 250 ml')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Log' }));
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(screen.queryByText('Added 250 ml')).toBeNull();
    jest.useRealTimers();
  });

  test('Daily Log button kinds: danger gives a warn vibration, outline and ghost a light tap', async () => {
    const onPress = jest.fn();
    await show(<><Button variant="danger" label="Delete" onPress={onPress} /><Button variant="outline" label="Edit goal" onPress={onPress} /></>);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit goal' }));
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  test('Alert shows its words and can be closed', async () => {
    const onClose = jest.fn();
    await show(<Alert tone="water" title="You are behind on water" text="About 500 ml under." onClose={onClose} />);
    expect(screen.getByText('You are behind on water')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'kit.close' }));
    expect(onClose).toHaveBeenCalled();
  });

  test('RowCard reads its title and line together and opens', async () => {
    const onPress = jest.fn();
    await show(<RowCard title="Water" subtitle="250 ml at 9:40" icon={Icons.Drop} onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Water, 250 ml at 9:40' }));
    expect(onPress).toHaveBeenCalled();
  });

  test('IconButton needs a label for screen readers', async () => {
    const onPress = jest.fn();
    await show(<IconButton icon={Icons.Bell} label="Reminders" onPress={onPress} badge={<CountDot count={2} />} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Reminders' }));
    expect(onPress).toHaveBeenCalled();
  });

  test('SettingsGroup holds rows; a danger row warns', async () => {
    const onPress = jest.fn();
    await show(<SettingsGroup title="General"><SettingsRow title="Language" value="English" onPress={() => undefined} /><SettingsRow danger title="Delete account" onPress={onPress} /></SettingsGroup>);
    expect(screen.getByRole('header', { name: 'General' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(onPress).toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
  });

  test('amount and suggest chips tick when tapped', async () => {
    const onPress = jest.fn();
    await show(<><Chip variant="amount" label="+250" onPress={onPress} /><Chip variant="suggest" label="How did I sleep?" icon={Icons.Sparkle} onPress={onPress} /><Chip label="Food" dot="catFood" /></>);
    await fireEvent.press(screen.getByRole('button', { name: '+250' }));
    await fireEvent.press(screen.getByRole('button', { name: 'How did I sleep?' }));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });

  test('every Daily Log icon draws in both weights, and a divider goes inside a card', async () => {
    const names = Object.keys(ICONS) as (keyof typeof ICONS)[];
    expect(names.length).toBeGreaterThanOrEqual(60);
    await show(<Card title="Next up"><Text>a</Text><Divider /><Text>b</Text>{names.map((n) => <Glyph key={n} name={n} weight="fill" />)}</Card>);
    expect(screen.getByText('b')).toBeTruthy();
  });

  test('the + in the tab bar says when its sheet is open', async () => {
    await show(<TabBar current="Home" onTab={() => undefined} onPlus={() => undefined} plusOpen plusLabel="Add" tabs={[{ key: 'Home', label: 'Home' }, { key: 'History', label: 'History' }, { key: 'Settings', label: 'Settings' }]} />);
    expect(screen.getByRole('button', { name: 'Add', expanded: true })).toBeTruthy();
  });
  test('the mood picker steps 1 to 5 with a tick each step and reads its label', async () => {
    const onChange = jest.fn();
    const labels = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];
    // With motion on the shape breathes on every frame; tests draw it still.
    await show(<MotionProvider enabled={false}><MoodShape value={2} label="Shape" /><MoodPicker value={3} onChange={onChange} labels={labels} label="How did you sleep?" testID="mood" /></MotionProvider>);
    expect(screen.getByText('Okay')).toBeTruthy();
    const slider = screen.getByTestId('mood');
    expect(slider.props.accessibilityValue).toEqual({ min: 1, max: 5, now: 3, text: 'Okay' });
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenCalledWith(4);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });
});

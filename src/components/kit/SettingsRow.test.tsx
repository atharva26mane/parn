// SettingsGroup's look rules: words never sit bare against the card's round edge, Settings' short rows, line starts.
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { Icons } from '.';
import { KitText } from './KitText';
import { SettingsGroup, SettingsNote, SettingsRow, SettingsText } from './SettingsRow';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = async (ui: ReactElement) => render(<GestureHandlerRootView><ThemeProvider theme={theme}>{ui}</ThemeProvider></GestureHandlerRootView>);
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('SettingsGroup', () => {
  test('bare text in a card gets a row\'s padding and height, so a short line is never cut by the round corners', async () => {
    await show(<SettingsGroup title="What the AI remembers"><KitText>Nothing yet.</KitText></SettingsGroup>);
    type Node = { parent: Node | null; props: { style?: unknown } };
    let el: Node | null = screen.getByText('Nothing yet.') as unknown as Node;
    while (el && flat(el).paddingVertical === undefined) el = el.parent;
    expect(el && flat(el)).toMatchObject({ paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 });
  });

  test('text that brings its own style is left as it is', async () => {
    await show(<SettingsGroup><KitText style={{ padding: 16 }}>Own padding</KitText></SettingsGroup>);
    expect(flat(screen.getByText('Own padding').parent as never).paddingHorizontal).toBeUndefined();
  });

  test('SettingsText draws a grey line, or holds its own parts', async () => {
    await show(<SettingsGroup><SettingsText text="Empty" testID="t1" /><SettingsText testID="t2"><KitText>Mine</KitText></SettingsText></SettingsGroup>);
    expect(screen.getByTestId('t1')).toHaveTextContent('Empty');
    expect(screen.getByTestId('t2')).toHaveTextContent('Mine');
    expect(flat(screen.getByTestId('t1'))).toMatchObject({ minHeight: 48, paddingHorizontal: 16 });
  });

  test('dense groups (the Settings page) have 48 tall rows, a 4 gap under the title and 12 under the card', async () => {
    await show(<SettingsGroup dense title="Account" testID="g"><SettingsRow title="Lock" onPress={() => undefined} testID="r" /></SettingsGroup>);
    expect(flat(screen.getByTestId('r')).minHeight).toBe(48);
    expect(flat(screen.getByTestId('g')).marginBottom).toBe(12);
    expect(flat(screen.getByRole('header', { name: 'Account' })).marginBottom).toBe(4);
  });

  test('normal groups keep 56 tall rows, and a style can take the space under the card away', async () => {
    await show(<SettingsGroup style={{ marginBottom: 0 }} testID="g"><SettingsRow title="Lock" onPress={() => undefined} testID="r" /></SettingsGroup>);
    expect(flat(screen.getByTestId('r')).minHeight).toBe(56);
    expect(flat(screen.getByTestId('g')).marginBottom).toBe(0);
  });

  test('a line starts after the icon above a row with one, under the text above a row without, none above a note', async () => {
    const { toJSON } = await show(
      <SettingsGroup>
        <SettingsRow title="A" icon={Icons.Lock} onPress={() => undefined} />
        <SettingsRow title="B" icon={Icons.Lock} onPress={() => undefined} />
        <SettingsRow title="C" onPress={() => undefined} />
        <SettingsNote text="Note" />
      </SettingsGroup>,
    );
    const lines: number[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      const node = n as { props?: { style?: unknown }; children?: unknown[] };
      const st = node.props?.style ? (StyleSheet.flatten(node.props.style as never) as Record<string, unknown>) : null;
      if (st && st.height === 1 && typeof st.marginLeft === 'number') lines.push(st.marginLeft);
      (node.children ?? []).forEach(walk);
    };
    walk(toJSON());
    expect(lines).toEqual([60, 16]);
  });
});

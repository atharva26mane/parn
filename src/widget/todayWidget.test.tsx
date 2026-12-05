import * as SecureStore from 'expo-secure-store';
import { buildSnapshot, encodeSnapshot, decodeSnapshot } from './snapshot';
import { representationFor } from './representation';
import { buildPlan } from '../plan/engine';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree') as { buildWidgetTree: (e: unknown) => unknown };
type Tree = { props: { text?: string }; children?: Tree[] };
const texts = (t: Tree): string[] => [t.props?.text, ...(t.children ?? []).flatMap((c) => texts(c))].filter((x): x is string => typeof x === 'string' && x.length > 0);
const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };

describe('Today widget', () => {
  it('shows up to 3 to-dos, shortens long titles and counts the rest', async () => {
    const now = new Date();
    const todos = [{ title: 'Pay bill', done: false }, { title: 'x'.repeat(60), done: false }, { title: 'Call mom', done: true }, { title: 'Extra', done: false }];
    const snap = buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs: [] }), logs: [], lang: 'en', now, todos });
    expect(snap.o).toHaveLength(3);
    expect(snap.o?.[1][0].length).toBe(40);
    expect(snap.m).toBe(1);
    expect(encodeSnapshot(snap).length).toBeLessThan(1500);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(encodeSnapshot(snap));
    const shown = texts(buildWidgetTree((await representationFor('ParnToday')).light) as Tree);
    expect(shown).toEqual(expect.arrayContaining(['Today', 'Pay bill', 'Call mom', '+1 more']));
  });
  it('older snapshots without to-dos still decode and show the empty line', async () => {
    const now = new Date();
    const snap = buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs: [] }), logs: [], lang: 'en', now });
    const old = { ...snap } as Record<string, unknown>;
    delete old.o;
    delete old.m;
    expect(decodeSnapshot(JSON.stringify(old))).not.toBeNull();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(JSON.stringify(old));
    const shown = texts(buildWidgetTree((await representationFor('ParnToday')).light) as Tree);
    expect(shown).toContain('Nothing to do. Enjoy your day.');
  });
  it('with no snapshot it still draws one line', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    const shown = texts(buildWidgetTree((await representationFor('ParnToday')).light) as Tree);
    expect(shown.length).toBeGreaterThan(0);
  });
});

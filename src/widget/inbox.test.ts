import { Linking } from 'react-native';
import { buildLogNextUrl, LINK_OPEN, LINK_OPEN_TODO, LINK_OPEN_WATER } from './link';

const mockWrite = jest.fn(async (_t: unknown) => undefined);
jest.mock('./diagnostics', () => ({ writeLastTap: (t: unknown) => mockWrite(t), readLastTap: jest.fn(), onLastTapChanged: jest.fn() }));

const logUrl = buildLogNextUrl({ slot: 'water:2026-03-10:1400', ml: 150, at: Date.now() });
type Inbox = typeof import('./linkInbox');

async function start(initial: string | null) {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(initial);
  let emit: (e: { url: string }) => void = () => undefined;
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, fn: (e: { url: string }) => void) => { emit = fn; return { remove: () => undefined }; }) as unknown as typeof Linking.addEventListener);
  let inbox!: Inbox;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    inbox = require('./linkInbox');
  });
  inbox.startLinkInbox();
  await new Promise((r) => setTimeout(r, 0));
  return { inbox, emit: (url: string) => emit({ url }) };
}
beforeEach(() => mockWrite.mockClear());

describe('widget link inbox', () => {
  it('a cold-start "Log next sip" link is kept for the app and writes a line at once', async () => {
    const { inbox } = await start(logUrl);
    expect(mockWrite).toHaveBeenCalledWith(expect.objectContaining({ result: 'opened', reason: 'received' }));
    expect(inbox.takePendingLink()).toBe(logUrl);
    expect(inbox.takePendingLink()).toBeNull();
  });

  it('a link while the app is open reaches a listener once, even if no screen was listening before', async () => {
    const { inbox, emit } = await start(null);
    emit(logUrl); // nobody listening yet: kept
    const seen: string[] = [];
    expect(inbox.takePendingLink()).toBe(logUrl);
    const off = inbox.onWidgetLink((u) => seen.push(u));
    emit(logUrl);
    off();
    emit(logUrl);
    expect(seen).toEqual([logUrl]);
  });

  it('a body tap or "Open Parn" tap writes "opened Parn only"; other links are ignored', async () => {
    const { inbox, emit } = await start(null);
    emit(LINK_OPEN);
    expect(mockWrite).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'opened', reason: 'open_only' }));
    mockWrite.mockClear();
    emit('https://example.com/x');
    expect(mockWrite).not.toHaveBeenCalled();
    expect(inbox.takePendingLink()).toBeNull();
  });

  it('an old waiting link is not logged later', async () => {
    const { inbox } = await start(logUrl);
    const real = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(real + 5 * 60_000);
    expect(inbox.takePendingLink()).toBeNull();
    spy.mockRestore();
  });

  it('a cold-start body tap that asks for Water or To-do is kept for the app, once, while fresh', async () => {
    const { inbox, emit } = await start(LINK_OPEN_WATER);
    expect(mockWrite).toHaveBeenCalledWith(expect.objectContaining({ result: 'opened', reason: 'open_only' }));
    expect(inbox.takePendingLink()).toBeNull();
    expect(inbox.takePendingGo()).toBe('water');
    expect(inbox.takePendingGo()).toBeNull();
    emit(LINK_OPEN);
    expect(inbox.takePendingGo()).toBeNull();
    emit(LINK_OPEN_TODO);
    const real = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(real + 5 * 60_000);
    expect(inbox.takePendingGo()).toBeNull();
    spy.mockRestore();
  });
});

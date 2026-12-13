// Test-only stand-in for the native call alarms (modules/parn-alarm). Not imported by the app.
import { setCallNativeForTests } from './call';

export type FakeCall = { id: string; at: number; daily: boolean; spec: Record<string, unknown> & { data: string } };

export function installFakeCallNative(opts: { fullScreen?: boolean } = {}) {
  const calls = new Map<string, FakeCall>();
  const presses: { id: string; action: string; data: string; at: number }[] = [];
  const opened: string[] = [];
  const native = {
    scheduleCall: (id: string, at: number, daily: boolean, spec: string) => { calls.set(id, { id, at, daily, spec: JSON.parse(spec) }); },
    cancelCall: (id: string) => { calls.delete(id); },
    cancelCallPrefix: (p: string) => { for (const id of [...calls.keys()]) if (id.startsWith(p)) calls.delete(id); },
    scheduledCalls: () => JSON.stringify([...calls.values()].map((c) => ({ id: c.id, at: c.at, daily: c.daily, data: c.spec.data }))),
    takeCallActions: () => { const out = JSON.stringify(presses); presses.length = 0; return out; },
    setupCallChannels: () => undefined,
    canFullScreen: () => opts.fullScreen ?? true,
    openFullScreenSettings: () => { opened.push('settings'); },
  };
  setCallNativeForTests(native);
  return {
    calls,
    opened,
    press: (id: string, action: 'done' | 'snooze', data: unknown, at = 0) => { presses.push({ id, action, data: JSON.stringify(data), at }); },
    data: (id: string) => JSON.parse(calls.get(id)?.spec.data ?? 'null') as unknown,
    remove: () => setCallNativeForTests(null),
  };
}

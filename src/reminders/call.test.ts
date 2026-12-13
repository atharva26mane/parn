import { callsAvailable, canFullScreen, scheduleCall, scheduledCalls, setCallNativeForTests, takeCallPresses } from './call';
import { installFakeCallNative } from './fakeCallNative';

const spec = { title: 'T', body: 'B', done: 'Done', snooze: 'Snooze', stopMs: 120_000, mode: 'system' as const, light: { bg: 'a', text: 'b', text2: 'c', accent: 'd', onAccent: 'e', line: 'f' }, dark: { bg: 'a', text: 'b', text2: 'c', accent: 'd', onAccent: 'e', line: 'f' }, channels: { loud: 'l', full: 'f', quiet: 'q' }, data: JSON.stringify({ x: 1 }) };

afterEach(() => setCallNativeForTests(null));

describe('call alerts bridge', () => {
  it('does nothing without the native module', () => {
    setCallNativeForTests(null);
    expect(callsAvailable()).toBe(false);
    expect(canFullScreen()).toBe(false);
    scheduleCall('water:1', new Date(), false, spec);
    expect(scheduledCalls()).toEqual([]);
    expect(takeCallPresses()).toEqual([]);
  });

  it('schedules, lists by prefix and reads back the data', () => {
    const fake = installFakeCallNative();
    scheduleCall('water:1', new Date(1000), false, spec);
    scheduleCall('todo:2', new Date(2000), true, spec);
    expect(scheduledCalls('todo:')).toEqual([{ id: 'todo:2', at: 2000, daily: true, data: { x: 1 } }]);
    expect(fake.calls.get('water:1')?.spec.stopMs).toBe(120_000);
  });

  it('takes each press once and drops broken ones', () => {
    const fake = installFakeCallNative();
    fake.press('a', 'done', { y: 2 }, 5);
    fake.press('b', 'odd' as 'done', {});
    expect(takeCallPresses()).toEqual([{ id: 'a', action: 'done', data: { y: 2 }, at: 5 }]);
    expect(takeCallPresses()).toEqual([]);
  });
});

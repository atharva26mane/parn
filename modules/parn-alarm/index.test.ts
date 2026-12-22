import { nativeTestsAvailable, setParnAlarmNativeForTests, startWidgetTick, stopWidgetTick, testBuzz, testCall, type ParnAlarmExtras } from './index';

function fake(overrides: Partial<ParnAlarmExtras> = {}) {
  const calls: string[] = [];
  const n: ParnAlarmExtras = {
    testCall: (spec) => { calls.push(`call:${spec}`); return 'parncall-test:1'; },
    testBuzz: () => { calls.push('buzz'); },
    startWidgetTick: () => { calls.push('start'); },
    stopWidgetTick: () => { calls.push('stop'); },
    ...overrides,
  };
  setParnAlarmNativeForTests(n);
  return calls;
}

afterEach(() => setParnAlarmNativeForTests(null));

describe('parn-alarm extras', () => {
  it('does nothing without the native module', () => {
    setParnAlarmNativeForTests(null);
    expect(nativeTestsAvailable()).toBe(false);
    expect(testCall({ title: 'x' })).toBeNull();
    expect(testBuzz()).toBe(false);
    expect(() => startWidgetTick()).not.toThrow();
    expect(() => stopWidgetTick()).not.toThrow();
  });

  it('sends the test alert as JSON and returns its id', () => {
    const calls = fake();
    expect(nativeTestsAvailable()).toBe(true);
    expect(testCall({ title: 'Test', data: '{"kind":"test"}' })).toBe('parncall-test:1');
    expect(testCall('{"title":"Raw"}')).toBe('parncall-test:1');
    expect(calls).toEqual(['call:{"title":"Test","data":"{\\"kind\\":\\"test\\"}"}', 'call:{"title":"Raw"}']);
  });

  it('buzzes and turns the widget tick on and off', () => {
    const calls = fake();
    expect(testBuzz()).toBe(true);
    startWidgetTick();
    stopWidgetTick();
    expect(calls).toEqual(['buzz', 'start', 'stop']);
  });

  it('never throws when the native side fails', () => {
    fake({
      testCall: () => { throw new Error('bad json'); },
      testBuzz: () => { throw new Error('no vibrator'); },
      startWidgetTick: () => { throw new Error('x'); },
      stopWidgetTick: () => { throw new Error('x'); },
    });
    expect(testCall({})).toBeNull();
    expect(testBuzz()).toBe(false);
    expect(() => startWidgetTick()).not.toThrow();
    expect(() => stopWidgetTick()).not.toThrow();
  });
});

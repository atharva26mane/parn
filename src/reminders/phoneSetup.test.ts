import { askBattery, batteryAskAvailable, buzzTestAvailable, canExactAlarms, exactAvailable, ignoringBattery, openBattery, openExactAlarmSettings, setPhoneSetupNativeForTests, testBuzz } from './phoneSetup';

afterEach(() => setPhoneSetupNativeForTests(null));

describe('phone setup native calls', () => {
  it('answers safely without the native module (web, tests, older builds)', () => {
    setPhoneSetupNativeForTests(null);
    expect(exactAvailable()).toBe(false);
    expect(canExactAlarms()).toBe(true);
    expect(openExactAlarmSettings()).toBe(false);
    expect(batteryAskAvailable()).toBe(false);
    expect(ignoringBattery()).toBe(true);
    expect(askBattery()).toBe(false);
    expect(openBattery()).toBe(false);
    expect(buzzTestAvailable()).toBe(false);
    expect(testBuzz()).toBe(false);
  });

  it('passes the native answers through', () => {
    const buzz = jest.fn();
    setPhoneSetupNativeForTests({ canExactAlarms: () => false, openExactAlarmSettings: () => true, ignoringBattery: () => false, askBattery: () => true, openBattery: () => true, testBuzz: buzz });
    expect(exactAvailable()).toBe(true);
    expect(canExactAlarms()).toBe(false);
    expect(openExactAlarmSettings()).toBe(true);
    expect(ignoringBattery()).toBe(false);
    expect(askBattery()).toBe(true);
    expect(openBattery()).toBe(true);
    expect(testBuzz()).toBe(true);
    expect(buzz).toHaveBeenCalledTimes(1);
  });

  it('never throws when the native side fails', () => {
    const boom = () => { throw new Error('x'); };
    setPhoneSetupNativeForTests({ canExactAlarms: boom, openExactAlarmSettings: boom, ignoringBattery: boom, askBattery: boom, openBattery: boom, testBuzz: boom });
    expect(canExactAlarms()).toBe(true);
    expect(openExactAlarmSettings()).toBe(false);
    expect(ignoringBattery()).toBe(true);
    expect(askBattery()).toBe(false);
    expect(openBattery()).toBe(false);
    expect(testBuzz()).toBe(false);
  });
});

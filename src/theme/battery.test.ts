import { act, renderHook } from '@testing-library/react-native';
import { setBatteryApiForTests, useBatterySaver } from './battery';

afterEach(() => setBatteryApiForTests(null));

describe('useBatterySaver', () => {
  it('is false where the battery cannot be read (web, tests, older builds)', async () => {
    setBatteryApiForTests(null);
    const { result } = await renderHook(() => useBatterySaver());
    expect(result.current).toBe(false);
  });

  it('reads Power saving mode and follows its changes', async () => {
    let listener: ((e: { lowPowerMode: boolean }) => void) | null = null;
    const remove = jest.fn();
    setBatteryApiForTests({
      isLowPowerModeEnabledAsync: () => Promise.resolve(true),
      addLowPowerModeListener: (cb) => { listener = cb; return { remove }; },
    });
    const { result, unmount } = await renderHook(() => useBatterySaver());
    await act(async () => { await Promise.resolve(); });
    expect(result.current).toBe(true);
    await act(async () => { listener?.({ lowPowerMode: false }); });
    expect(result.current).toBe(false);
    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('stays false when the phone call fails', async () => {
    setBatteryApiForTests({
      isLowPowerModeEnabledAsync: () => Promise.reject(new Error('no')),
      addLowPowerModeListener: () => { throw new Error('no'); },
    });
    const { result } = await renderHook(() => useBatterySaver());
    await act(async () => { await Promise.resolve(); });
    expect(result.current).toBe(false);
  });
});

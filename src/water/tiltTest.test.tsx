import { act, renderHook } from '@testing-library/react-native';
import { clampTilt, useTiltTest } from './tiltTest';

let mockListener: ((e: { x: number; y: number; z: number }) => void) | null = null;
const mockRemove = jest.fn();
jest.mock('expo-sensors', () => ({
  Accelerometer: {
    setUpdateInterval: jest.fn(),
    addListener: (cb: (e: { x: number; y: number; z: number }) => void) => { mockListener = cb; return { remove: mockRemove }; },
  },
}));

describe('tilt test', () => {
  it('keeps the tilt within ±24°', () => {
    expect(clampTilt(40)).toBe(24);
    expect(clampTilt(-30)).toBe(-24);
    expect(clampTilt(5)).toBe(5);
  });

  it('starts on a tap, counts the readings, and stops on a second tap or when the screen goes', async () => {
    jest.useFakeTimers();
    const { result, rerender } = await renderHook(({ active }: { active: boolean }) => useTiltTest(active), { initialProps: { active: true } });
    expect(result.current.readout).toBeNull();
    await act(async () => { result.current.toggle(); });
    expect(result.current.running).toBe(true);
    await act(async () => { mockListener?.({ x: 0.2, y: 0, z: 1 }); mockListener?.({ x: 0.2, y: 0, z: 1 }); jest.advanceTimersByTime(300); });
    expect(result.current.readout).toMatchObject({ count: 2, x: 0.2 });
    expect(result.current.readout?.tilt).toBeGreaterThan(0);
    await act(async () => { result.current.toggle(); });
    expect(result.current.readout).toBeNull();
    expect(mockRemove).toHaveBeenCalled();
    await act(async () => { result.current.toggle(); });
    await rerender({ active: false });
    expect(result.current.running).toBe(false);
    jest.useRealTimers();
  });
});

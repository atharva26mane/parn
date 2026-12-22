// Settings, Advanced, "Tilt test" (Daily Log Next settings tiltTap): a tap starts a live readout of the phone's tilt,
// the way the water tank reads it, so the owner can check the sensor works; another tap stops it. The tilt comes from
// the accelerometer, as in LiveWater (tiltFromAccel, kept within ±24°). Android has no separate "turn" events, so the
// readout shows the tilt, the number of motion readings with the sideways pull, and whether reduced motion is on.
import { useEffect, useRef, useState } from 'react';
import { Accelerometer } from 'expo-sensors';
import { useReducedMotion } from 'react-native-reanimated';
import { tiltFromAccel } from './liveWater';

/** DLN updates the readout every 300 ms. */
export const TILT_TEST_TICK_MS = 300;
/** Readings come at the same pace as the water tank's (LiveWater). */
const READ_EVERY_MS = 80;

export type TiltReadout = { tilt: number; count: number; x: number | null; reduced: boolean };

/** DLN: the tilt shown is kept within ±24°. */
export const clampTilt = (deg: number): number => Math.max(-24, Math.min(24, deg));

/** The readout's parts, or null while the test is off. `active` false (screen not shown) stops it. */
export function useTiltTest(active: boolean): { readout: TiltReadout | null; running: boolean; toggle: () => void } {
  const [running, setRunning] = useState(false);
  const [readout, setReadout] = useState<TiltReadout | null>(null);
  const reduced = useReducedMotion();
  const st = useRef({ count: 0, x: null as number | null });

  useEffect(() => {
    if (!running || !active) return;
    st.current = { count: 0, x: null };
    let sub: { remove(): void } | null = null;
    try {
      Accelerometer.setUpdateInterval(READ_EVERY_MS);
      sub = Accelerometer.addListener(({ x }) => {
        st.current.count++;
        st.current.x = x;
      });
    } catch {
      sub = null;
    }
    const tick = () => {
      const x = st.current.x;
      setReadout({ tilt: clampTilt(x === null ? 0 : tiltFromAccel(x)), count: st.current.count, x, reduced });
    };
    tick();
    const timer = setInterval(tick, TILT_TEST_TICK_MS);
    return () => { clearInterval(timer); sub?.remove(); };
  }, [running, active, reduced]);

  // Leaving the screen ends the test, as leaving DLN's Settings page does (state adjusted while rendering).
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setRunning(false);
  }

  return {
    readout: running ? readout : null,
    running,
    toggle: () => setRunning((r) => { if (r) setReadout(null); return !r; }),
  };
}

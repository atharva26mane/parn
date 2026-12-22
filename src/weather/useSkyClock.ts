// One clock for every loop on the past-day page (clouds, birds, rain, snow, the storm flash, lava, smoke, embers):
// seconds from 0 to CLOCK_S, linear, again and again. With reduced motion or battery saver it stops on one still frame.
import { useEffect } from 'react';
import { cancelAnimation, Easing, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { CLOCK_S } from './sky';

/** The still frame (seconds) shown when nothing moves: drops and flakes spread over the sky, no flash. */
export const STILL_T = 2.5;

export function useSkyClock(animate: boolean): SharedValue<number> {
  const t = useSharedValue(animate ? 0 : STILL_T);
  useEffect(() => {
    cancelAnimation(t);
    if (!animate) {
      t.set(STILL_T);
      return;
    }
    t.set(0);
    t.set(withRepeat(withTiming(CLOCK_S, { duration: CLOCK_S * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(t);
  }, [animate, t]);
  return t;
}

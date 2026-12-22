// Daily Log Next's More page enter (features/more/more.css mo-in): the page fades in and rises 8 px over 220 ms
// (--dur-med, --ease-out) each time the tab is shown. With reduced motion or battery saver it stands still.
import { useContext, useEffect } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion, useMotionEnabled } from '../theme/motion';

export const PAGE_RISE = 8;

export function usePageEnter() {
  const animate = useMotionEnabled();
  const nav = useContext(NavigationContext);
  const fade = useSharedValue(1);
  const rise = useSharedValue(0);

  useEffect(() => {
    const play = () => {
      if (!animate) {
        fade.set(1);
        rise.set(0);
        return;
      }
      fade.set(0);
      rise.set(PAGE_RISE);
      fade.set(withTiming(1, { duration: motion.base, easing: motion.ease }));
      rise.set(withTiming(0, { duration: motion.base, easing: motion.ease }));
    };
    play();
    // Outside a navigator (tests) there is no focus event; the first show is enough.
    return nav ? nav.addListener('focus', play) : undefined;
  }, [animate, fade, nav, rise]);

  return useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ translateY: rise.get() }] }));
}

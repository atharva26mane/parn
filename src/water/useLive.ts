// When the Water tab's loops may run: the tab is in front and the app is open (DLN pauses its live water when the
// tank is off screen or the page is hidden). Outside a navigator (tests) the screen counts as in front.
import { useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContext } from '@react-navigation/native';

export function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => (navigation ? navigation.isFocused() : true));
  useEffect(() => {
    if (!navigation) return undefined;
    const on = navigation.addListener('focus', () => setFocused(true));
    const off = navigation.addListener('blur', () => setFocused(false));
    return () => { on(); off(); };
  }, [navigation]);
  return focused;
}

export function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** DLN countUp(): the shown number runs from the last shown value to the new total. The first look of the session counts up from 0. */
let lastShown: number | null = null;

export function useCountUp(total: number, animate: boolean, ms: (from: number, to: number) => number): number {
  const [shown, setShown] = useState(() => (animate ? (lastShown ?? 0) : total));
  const cur = useRef(shown);
  useEffect(() => {
    const from = cur.current;
    lastShown = total;
    if (!animate || from === total) { cur.current = total; setShown(total); return undefined; }
    const dur = ms(from, total);
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - start) / dur);
      const e = 1 - (1 - p) * (1 - p); // power2.out
      const v = p >= 1 ? total : Math.round(from + (total - from) * e);
      cur.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [animate, ms, total]);
  return shown;
}

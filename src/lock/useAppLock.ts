import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { hasPin } from './pin';

/** Locked on start and each time Parn comes back from the background, if a PIN is set. */
export function useAppLock(userId: string): { locked: boolean; unlock: () => void } {
  const [locked, setLocked] = useState(false);
  const wentAway = useRef(false);
  useEffect(() => {
    let active = true;
    void hasPin(userId).then((on) => { if (active && on) setLocked(true); });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') wentAway.current = true;
      if (s === 'active' && wentAway.current) {
        wentAway.current = false;
        void hasPin(userId).then((on) => { if (active && on) setLocked(true); });
      }
    });
    return () => { active = false; sub.remove(); };
  }, [userId]);
  return { locked, unlock: () => setLocked(false) };
}

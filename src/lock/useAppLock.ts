// Locks Parn when it starts and after 60 s in the background, if a PIN is set (Daily Log's rule).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { shouldLock } from '../logic/pinLock';
import { hasPin } from './pinStore';

export type LockState = 'checking' | 'locked' | 'open';

export function useAppLock(userId: string, clock: () => number = Date.now): { state: LockState; unlock: () => void } {
  const [state, setState] = useState<LockState>('checking');
  const awayAt = useRef<number | null>(null);
  useEffect(() => {
    let active = true;
    void hasPin(userId).then((on) => { if (active) setState(on ? 'locked' : 'open'); }, () => { if (active) setState('open'); });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') { if (awayAt.current === null) awayAt.current = clock(); return; }
      if (s !== 'active') return;
      const away = awayAt.current;
      awayAt.current = null;
      if (away === null) return;
      void hasPin(userId).then((on) => { if (active && shouldLock(on, away, clock())) setState('locked'); });
    });
    return () => { active = false; sub.remove(); };
  }, [clock, userId]);
  const unlock = useCallback(() => setState('open'), []);
  return { state, unlock };
}

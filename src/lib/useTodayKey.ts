import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { dayKey } from './day';

/** The current day key (4 AM rule). Checks every 30 seconds and when the app comes back to the foreground. */
export function useTodayKey(): string {
  const [key, setKey] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const check = () => setKey((prev) => {
      const next = dayKey(new Date());
      return next === prev ? prev : next;
    });
    const timer = setInterval(check, 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return key;
}

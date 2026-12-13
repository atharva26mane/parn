import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getCheckIn, getDb } from '../db';
import { getSleepRecord } from '../db/wellbeing';
import { useTodayKey } from '../lib/useTodayKey';
import type { SlotId } from '../logic/checkinSlots';
import { welcomeOpen, welcomeShows } from '../welcome/rules';
import type { DeckRequest } from './CheckinDeck';
import { AFTER_WELCOME_MS, AUTO_EVERY_MS, AUTO_FIRST_MS, AUTO_RESUME_MS } from './deck';
import { autoDeckSlot } from './deckData';
import { isCheckInDismissed, markCheckInDismissed, todayKey } from './logic';
import { getCheckInEnabled } from './prefs';

export type WelcomeStart = 1 | 2;

export type CheckInGate = {
  /** the morning welcome */
  open: boolean;
  at: WelcomeStart;
  close: () => void;
  show: (at?: WelcomeStart) => void;
  /** the check-in cards */
  deck: DeckRequest | null;
  openDeck: (slot?: SlotId | null, force?: boolean) => void;
  deckClosed: () => void;
};

/**
 * The morning welcome, as in Daily Log Next: it opens by itself from the 4 AM day start until 12:00 while today
 * is not answered or skipped, checked on start and each time the app comes back. After 12:00 Home shows
 * "Log last night's sleep" instead, which opens it at step 2.
 * `close` (Android back) keeps it closed until the next cold start; Skip and Save write today's answer.
 *
 * The check-in cards pop up by themselves like Daily Log Next's `auto`: 2.6 s after start, 0.9 s after the app
 * comes back, every 5 minutes, and 0.4 s after the welcome closes; never over the welcome, the cards themselves
 * or another sheet (`busy`), nor while Later has snoozed that check-in.
 */
export function useCheckInGate(userId: string, busy = false): CheckInGate {
  const [state, setState] = useState<{ open: boolean; at: WelcomeStart }>({ open: false, at: 1 });
  const [deck, setDeck] = useState<DeckRequest | null>(null);
  const dayKeyNow = useTodayKey();
  const held = useRef({ welcome: false, deck: false, busy });

  useEffect(() => {
    held.current = { welcome: state.open, deck: !!deck, busy };
  }, [state.open, deck, busy]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        if (isCheckInDismissed()) return;
        const db = await getDb();
        const now = new Date();
        const key = todayKey(now);
        const [row, sleep, enabled] = await Promise.all([getCheckIn(db, userId, key), getSleepRecord(db, userId, key), getCheckInEnabled(db, userId)]);
        if (active && enabled && welcomeShows(now, welcomeOpen(row, sleep))) {
          held.current.welcome = true;
          setState((s) => (s.open ? s : { open: true, at: 1 }));
        }
      } catch {
        // Never block the app because of the welcome.
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId, dayKeyNow]);

  const auto = useCallback(async () => {
    const h = held.current;
    if (h.welcome || h.deck || h.busy || AppState.currentState !== 'active') return;
    try {
      const slot = await autoDeckSlot(userId, new Date());
      const now = held.current;
      if (slot && !now.welcome && !now.deck && !now.busy) {
        now.deck = true;
        setDeck((d) => d ?? { slot, force: false, n: Date.now() });
      }
    } catch {
      // Never block the app because of the check-ins.
    }
  }, [userId]);

  useEffect(() => {
    const first = setTimeout(() => void auto(), AUTO_FIRST_MS);
    let resume: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') resume = setTimeout(() => void auto(), AUTO_RESUME_MS);
    });
    const every = setInterval(() => void auto(), AUTO_EVERY_MS);
    return () => {
      clearTimeout(first);
      clearTimeout(resume);
      clearInterval(every);
      sub.remove();
    };
  }, [auto]);

  const afterWelcome = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(afterWelcome.current), []);

  const openDeck = useCallback((slot?: SlotId | null, force = true) => setDeck({ slot: slot ?? null, force, n: Date.now() }), []);
  const deckClosed = useCallback(() => setDeck(null), []);

  return {
    open: state.open,
    at: state.at,
    show: (at: WelcomeStart = 1) => setState({ open: true, at }),
    close: () => {
      markCheckInDismissed();
      held.current.welcome = false;
      setState((s) => ({ ...s, open: false }));
      clearTimeout(afterWelcome.current);
      afterWelcome.current = setTimeout(() => void auto(), AFTER_WELCOME_MS);
    },
    deck,
    openDeck,
    deckClosed,
  };
}

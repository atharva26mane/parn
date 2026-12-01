import { Linking } from 'react-native';
import { writeLastTap } from './diagnostics';
import { isLogNextLink, isWidgetLink } from './link';

// Receives widget links as soon as the JS bundle loads (index.ts), before any screen exists, so a tap is never lost
// while the app is starting, signing in, or re-subscribing a screen. Every link writes a "Last widget tap" line at once.
type Listener = (url: string) => void;
const listeners = new Set<Listener>();
let pending: { url: string; at: number } | null = null;
let started = false;
const MAX_PENDING_MS = 60_000;

function accept(url: string | null | undefined): void {
  if (!isWidgetLink(url)) return;
  if (isLogNextLink(url)) {
    void writeLastTap({ at: Date.now(), result: 'opened', reason: 'received' }); // replaced by the final result when it is handled
    pending = { url, at: Date.now() };
  } else {
    void writeLastTap({ at: Date.now(), result: 'opened', reason: 'open_only' });
  }
  listeners.forEach((fn) => fn(url));
}

export function startLinkInbox(): void {
  if (started) return;
  started = true;
  void Linking.getInitialURL().then(accept).catch(() => undefined);
  Linking.addEventListener('url', ({ url }) => accept(url));
}

/** The "Log next sip" link that arrived before the signed-in app was ready, if it is still fresh. */
export function takePendingLink(): string | null {
  const p = pending;
  pending = null;
  return p && Date.now() - p.at <= MAX_PENDING_MS ? p.url : null;
}

export function dropPendingLink(): void {
  pending = null;
}

export function onWidgetLink(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

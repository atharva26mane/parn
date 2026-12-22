import { Linking } from 'react-native';
import { writeLastTap } from './diagnostics';
import { isLogNextLink, isWidgetLink, widgetLinkGo, type WidgetGo } from './link';

// Receives widget links as soon as the JS bundle loads (index.ts), before any screen exists, so a tap is never lost
// while the app is starting, signing in, or re-subscribing a screen. Every link writes a "Last widget tap" line at once.
type Listener = (url: string) => void;
const listeners = new Set<Listener>();
let pending: { url: string; at: number } | null = null;
/** A body tap that asks for a screen (Water or To-do), kept until the signed-in app can open it. */
let pendingGo: { go: WidgetGo; at: number } | null = null;
let started = false;
const MAX_PENDING_MS = 60_000;

function accept(url: string | null | undefined): void {
  if (!isWidgetLink(url)) return;
  if (isLogNextLink(url)) {
    void writeLastTap({ at: Date.now(), result: 'opened', reason: 'received' }); // replaced by the final result when it is handled
    pending = { url, at: Date.now() };
  } else {
    void writeLastTap({ at: Date.now(), result: 'opened', reason: 'open_only' });
    const go = widgetLinkGo(url);
    if (go) pendingGo = { go, at: Date.now() };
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

/** The screen a widget body tap asked for before the signed-in app was ready, if it is still fresh. */
export function takePendingGo(): WidgetGo | null {
  const p = pendingGo;
  pendingGo = null;
  return p && Date.now() - p.at <= MAX_PENDING_MS ? p.go : null;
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

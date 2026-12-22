// The water sound, from Daily Log Next (features/water/fx.ts plop(), lib/water/quick.ts soundOn / shouldPlop, Settings
// Advanced "Water sound"): a short plop when today's water goes up. Off unless turned on. A phone setting.
// The plop is DLN's two Web Audio sine tones (620 to 170 Hz, then 900 to 300 Hz 90 ms later), rendered once to
// assets/sounds/water-plop.wav and played with expo-audio.
import { useEffect, useState } from 'react';
import { getDb } from '../db';
import { getSetting, setSetting } from '../db/profile';

const KEY = 'water.sound';
/** No plop in the first 3 s after the app starts (water that loads is not water just logged). */
export const PLOP_BOOT_QUIET_MS = 3000;

/** Stored 'on' means on; anything else (nothing stored) is off, as in DLN. */
export const soundOn = (stored: string | null | undefined) => stored === 'on';

/** DLN shouldPlop: today's total went up, not right after start, not on a past day. */
export function shouldPlop(lastTotal: number | null, total: number, msSinceBoot: number, past = false): boolean {
  return lastTotal !== null && total > lastTotal && msSinceBoot > PLOP_BOOT_QUIET_MS && !past;
}

let on: boolean | null = null;
const listeners = new Set<(v: boolean) => void>();
const emit = (v: boolean) => listeners.forEach((fn) => fn(v));

export async function getWaterSoundOn(): Promise<boolean> {
  if (on === null) on = soundOn(await getSetting(await getDb(), KEY));
  return on;
}

/** Saves the switch. Turning it on plays the plop once, as DLN's Settings row does. */
export async function setWaterSoundOn(next: boolean): Promise<void> {
  await setSetting(await getDb(), KEY, next ? 'on' : 'off');
  on = next;
  emit(next);
  if (next) playPlop();
}

/** The switch for Settings and the Water tab: [on, set]. */
export function useWaterSound(): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState(on ?? false);
  useEffect(() => {
    let live = true;
    listeners.add(setValue);
    void getWaterSoundOn().then((v) => { if (live) setValue(v); }).catch(() => undefined);
    return () => { live = false; listeners.delete(setValue); };
  }, []);
  return [value, (next: boolean) => { setValue(next); void setWaterSoundOn(next).catch(() => undefined); }];
}

type Player = { seekTo: (s: number) => Promise<void> | void; play: () => void };
let player: Player | null = null;

/** Plays the plop when the sound is on. Never throws: a phone without audio just stays quiet. */
export function playPlop(): void {
  if (!on) return;
  try {
    if (!player) {
      // Loaded only when needed, so the audio module stays out of the way until the switch is on.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const audio = require('expo-audio') as typeof import('expo-audio');
      // Mixes with music already playing and never plays in the background.
      void audio.setAudioModeAsync({ interruptionMode: 'mixWithOthers', shouldPlayInBackground: false, playsInSilentMode: false }).catch(() => undefined);
      player = audio.createAudioPlayer(require('../../assets/sounds/water-plop.wav'));
    }
    const p = player;
    void Promise.resolve(p.seekTo(0)).catch(() => undefined).then(() => p.play());
  } catch {
    player = null;
  }
}

/** Tests only. */
export function resetWaterSoundForTests(): void {
  on = null;
  player = null;
  listeners.clear();
}

// The app's data and settings, read and written with the exact old keys and shapes.
// Mirrors the old globals `allData` and `SETTINGS` and the functions loadData/saveData/
// loadSettings/saveSettings/restoreFromMirror. UI code subscribes to changes.
import { KEYS, LEGACY_AI_KEYS } from './keys';
import { lsDel, lsGet, lsSet } from './local';
import { mirrorGet, mirrorSet } from './mirror';
import type { AllData, Settings } from './types';

type Listener = () => void;

export function parseData(raw: string | null): AllData {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AllData) : {};
  } catch {
    return {};
  }
}

export function parseSettings(raw: string | null): Settings {
  try {
    const o = JSON.parse(raw || '{}');
    return o && typeof o === 'object' ? (o as Settings) : {};
  } catch {
    return {};
  }
}

export function loadData(): AllData {
  return parseData(lsGet(KEYS.data));
}

export function loadSettings(): Settings {
  return parseSettings(lsGet(KEYS.settings));
}

/** Clamp the water goal exactly like the old WATER_TARGET_ML. */
export function waterTargetOf(s: Settings): number {
  return Math.min(6000, Math.max(500, Number(s.waterTarget) || 2500));
}

class Store {
  data: AllData = {};
  settings: Settings = {};
  private listeners = new Set<Listener>();
  /** Called after every local save (the cloud sync marks itself dirty here). */
  onSaved: (() => void) | null = null;
  /** Called when localStorage is full (old: toast "Could not save data (storage full)"). */
  onSaveError: ((msg: string) => void) | null = null;
  private version = 0;

  init(): void {
    LEGACY_AI_KEYS.forEach((k) => {
      lsDel(k);
      mirrorSet(k, null);
    });
    this.data = loadData();
    this.settings = loadSettings();
    this.emit();
  }

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = (): number => this.version;

  emit(): void {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  saveData(): void {
    const raw = JSON.stringify(this.data);
    if (!lsSet(KEYS.data, raw)) this.onSaveError?.('Could not save data (storage full)');
    mirrorSet(KEYS.data, raw);
    this.onSaved?.();
    this.emit();
  }

  saveSettings(): void {
    const raw = JSON.stringify(this.settings);
    lsSet(KEYS.settings, raw);
    mirrorSet(KEYS.settings, raw);
    this.onSaved?.();
    this.emit();
  }

  /** Write both without telling the cloud (used when a pull replaces local data: old `applyLocal` with mute). */
  writeQuiet(): void {
    const saved = this.onSaved;
    this.onSaved = null;
    try {
      this.saveData();
      this.saveSettings();
    } finally {
      this.onSaved = saved;
    }
  }

  get waterTarget(): number {
    return waterTargetOf(this.settings);
  }

  /** If the browser wiped localStorage, bring the data back from IndexedDB. Returns true when restored. */
  async restoreFromMirror(): Promise<boolean> {
    try {
      const cur = lsGet(KEYS.data);
      if (!cur) {
        const raw = await mirrorGet(KEYS.data);
        if (raw) {
          lsSet(KEYS.data, raw);
          this.data = loadData();
          this.emit();
          return true;
        }
      } else {
        mirrorSet(KEYS.data, cur);
      }
    } catch {
      /* ignore */
    }
    return false;
  }
}

export const store = new Store();

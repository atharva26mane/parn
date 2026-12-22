// Settings, Advanced: the "Weather sky" row (DLN settings index.tsx `wx`) and the words of the "Tilt test" row.
// The weather row's value is "21° · cloud", "On" or "Off"; a tap turns it on (asking for rough location then) or off,
// with DLN's toasts. Kept here so the Settings screen only adds two rows.
import { useState } from 'react';
import { Platform } from 'react-native';
import type { TFunction } from 'i18next';
import type { ToastInput } from '../components/kit/Toast';
import type { TiltReadout } from '../water/tiltTest';
import { setWeatherOn, useWeather } from './store';
import { wxLabelParts, type WxCache } from './wx';

/** The row value in the person's language. */
export function weatherValue(on: boolean, wx: WxCache | null, t: TFunction): string {
  const p = wxLabelParts(on, wx);
  if (p.kind === 'off') return t('extras.wx.off');
  if (p.kind === 'on') return t('extras.wx.on');
  return t('extras.wx.value', { temp: p.temp, sky: t(`extras.wx.kind.${p.sky}`) });
}

export function useWeatherRow(userId: string, t: TFunction, toast: (t: ToastInput) => void): { value: string; press: () => void } {
  const s = useWeather(userId);
  const [busy, setBusy] = useState(false);
  const press = () => {
    if (busy) return;
    const next = !s.on;
    // DLN: "Allow location to see your weather" shows while Android asks.
    if (next && Platform.OS !== 'web') toast({ message: t('extras.wx.toast.allow'), kind: 'info' });
    setBusy(true);
    void setWeatherOn(userId, next)
      .then((r) => {
        if (r === 'noGeo') toast({ message: t('extras.wx.toast.noGeo'), kind: 'warning' });
        else if (r === 'denied') toast({ message: t('extras.wx.toast.denied'), kind: 'warning' });
        else if (r === 'failed') toast({ message: t('extras.wx.toast.failed'), kind: 'warning' });
      })
      .catch(() => toast({ message: t('extras.wx.toast.failed'), kind: 'warning' }))
      .finally(() => setBusy(false));
  };
  return { value: weatherValue(s.on, s.wx, t), press };
}

/** The Tilt test row's small line: "Tap to test", or the live readout (DLN "tilt 3.2 | motion 41 (0.1)"). */
export function tiltText(r: TiltReadout | null, t: TFunction): string {
  if (!r) return t('extras.tilt.idle');
  const line = t('extras.tilt.line', { tilt: r.tilt.toFixed(1), n: r.count, x: r.x === null ? '-' : r.x.toFixed(1) });
  return r.reduced ? `${line} | ${t('extras.tilt.reduced')}` : line;
}

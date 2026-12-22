// The past-day page's painted backdrops and the weather sky, as drawing data (DLN src/features/today/Scene.tsx and
// src/design/legacy/01-main.css: .sky, .sky-fx, .wx-*, .cloud, .bird, .tod-box, .hm-*, .theme-bg). Colours are the
// drawing's own, like the shore and the forest scene; the screens read them from here. Times are DLN's CSS timings.
import type { WxKind } from './wx';

// ---------- Forest sky (past days are always "day": DLN moodFor(h, true)) ----------

export type ForestSky = { top: string; bottom: string; cloud: string };

/** DLN body defaults, then body[data-wx=...][data-mood="day"]. */
export function forestSky(kind: WxKind | null): ForestSky {
  if (kind === 'storm') return { top: '#55646d', bottom: '#8d9a9d', cloud: 'rgba(120,134,142,0.95)' };
  if (kind === 'rain' || kind === 'drizzle') return { top: '#7f929b', bottom: '#c3ccc6', cloud: 'rgba(120,134,142,0.95)' };
  if (kind === 'cloud' || kind === 'fog' || kind === 'snow') return { top: '#a3b4bb', bottom: '#e2e6d6', cloud: 'rgba(226,231,232,0.98)' };
  return { top: '#adc4ce', bottom: '#edf1d6', cloud: 'rgba(241,240,232,0.96)' };
}

/** The header words over each backdrop (DLN --head / --head-sub per theme, day mood). */
export const HEAD = {
  forest: { head: '#40513b', sub: '#526247' },
  himalaya: { head: '#fefae0', sub: '#c9d2bf' },
  volcano: { head: '#2c2622', sub: '#4d3f35' },
} as const;

/** Page colours behind the pictures (DLN body.theme-himalaya / body.theme-volcano background). */
export const PAGE_BG = { himalaya: '#3c3a2e', volcano: '#1c1411' } as const;

/**
 * The tree photo under the weather (DLN .tod-box --tod-f and --tod-fog). RN has no CSS filters, so the brightness
 * drop becomes a dark veil of the same strength over the photo; the mist band keeps DLN's opacity.
 */
export function treeWeather(kind: WxKind | null): { veil: number; fog: number } {
  switch (kind) {
    case 'rain':
    case 'drizzle': return { veil: 0.26, fog: 0.55 };
    case 'storm': return { veil: 0.45, fog: 0.6 };
    case 'fog': return { veil: 0, fog: 0.92 };
    case 'cloud': return { veil: 0.08, fog: 0.38 };
    default: return { veil: 0, fog: 0.22 };
  }
}
export const TREE_VEIL = '#000000';
export const TREE_FOG = '#f4f5ec';
/** DLN .tod-box aspect ratio (tree-cherry.webp, 1080 × 1445), at most 600 wide. */
export const TREE_RATIO = 1445 / 1080;
export const TREE_MAX_W = 600;

/** Birds hide in rain, drizzle, storm and snow; the sun dims in any weather but clear (DLN). */
export const birdsShow = (kind: WxKind | null): boolean => !(kind === 'rain' || kind === 'drizzle' || kind === 'storm' || kind === 'snow');

// ---------- moving parts ----------

/** Every loop on the page runs off one clock that counts seconds from 0 to CLOCK_S, then starts again. */
export const CLOCK_S = 3600;

/** Where a looping part is, 0..1, at clock `t` seconds (CSS: a negative delay starts it part-way). */
export function loopAt(t: number, durS: number, delayS = 0): number {
  'worklet';
  const p = (t - delayS) / durS;
  return p - Math.floor(p);
}

/** DLN .cloud c1, c2, c3: top, width, seconds across, delay, opacity. Drawn from x -200 to screen width + 200. */
export const CLOUDS = [
  { top: 28, width: 120, dur: 90, delay: -30, opacity: 1, still: 0.2 },
  { top: 92, width: 88, dur: 120, delay: -80, opacity: 0.8, still: 0.6 },
  { top: 150, width: 150, dur: 150, delay: -10, opacity: 0.7, still: 0.4 },
] as const;
export const CLOUD_PATH = 'M20 44 C6 44 2 30 14 26 C14 14 30 8 40 18 C46 6 70 6 76 20 C90 14 106 22 102 34 C112 36 112 44 100 44Z';

/** DLN .bird, .bird.b2: top, width, seconds across, delay. Flies from the right edge to the left with a dip. */
export const BIRDS = [
  { top: 60, width: 26, dur: 34, delay: 0 },
  { top: 84, width: 20, dur: 38, delay: -3 },
] as const;
export const BIRD_PATH = 'M1 8 Q7 1 13 7 Q19 1 25 8';
export const BIRD_STROKE = '#5f6f52';
export const BIRD_OPACITY = 0.8;

/** DLN @keyframes fly: x from width + 40 to -60, y 10, -14, 8. */
export function birdAt(p: number, w: number): { x: number; y: number } {
  'worklet';
  if (p < 0.5) {
    const q = p / 0.5;
    return { x: w + 40 + (w / 2 - (w + 40)) * q, y: 10 + (-14 - 10) * q };
  }
  const q = (p - 0.5) / 0.5;
  return { x: w / 2 + (-60 - w / 2) * q, y: -14 + (8 + 14) * q };
}

/** A small repeatable random (so the drops sit in the same places each time). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Drop = { left: number; dur: number; delay: number };

/** DLN WxLayers: 46 rain drops (0.55 to 0.95 s, up to 1.2 s in) and 30 snow flakes (5 to 10 s, up to 8 s in). */
export function makeDrops(): { rain: Drop[]; snow: Drop[] } {
  const r = seeded(46);
  const rain = Array.from({ length: 46 }, () => ({ left: r() * 100, delay: -(r() * 1.2), dur: 0.55 + r() * 0.4 }));
  const s = seeded(30);
  const snow = Array.from({ length: 30 }, () => ({ left: s() * 100, delay: -(s() * 8), dur: 5 + s() * 5 }));
  return { rain, snow };
}

/** Drizzle shows every other drop (DLN .wx-rain i:nth-child(2n) hidden). */
export const dropsFor = (kind: WxKind | null, rain: Drop[]): Drop[] =>
  kind === 'drizzle' ? rain.filter((_, i) => i % 2 === 0) : kind === 'rain' || kind === 'storm' ? rain : [];

/** DLN rainfall: from 20 px above the top, falling 300 px and 30 px left, tilted 12°. Snowfall: 300 px down, swaying. */
export const RAIN = { from: -20, fall: 300, drift: -30, angle: 12, width: 1.5, height: 16, top: 'rgba(255,255,255,0)', bottom: 'rgba(235,245,252,0.75)' } as const;
export const SNOW = { from: -10, fall: 300, size: 5, color: '#ffffff', opacity: 0.9 } as const;

export function snowAt(p: number): { x: number; y: number } {
  'worklet';
  if (p < 0.5) return { x: 14 * (p / 0.5), y: 150 * (p / 0.5) };
  const q = (p - 0.5) / 0.5;
  return { x: 14 + (-8 - 14) * q, y: 150 + 150 * q };
}

export const FOG = { top: 'rgba(238,241,230,0.15)', bottom: 'rgba(238,241,230,0.62)' } as const;
export const FLASH = '#ffffff';
/** DLN @keyframes flash over 9 s: dark, then a bright flicker at 92 to 94 %. */
export const FLASH_S = 9;
export function flashAt(p: number): number {
  'worklet';
  const at = [0, 0.91, 0.92, 0.93, 0.936, 0.94, 1];
  const v = [0, 0, 0.55, 0.1, 0.4, 0, 0];
  for (let i = 0; i < at.length - 1; i++) {
    if (p <= at[i + 1]) return v[i] + (v[i + 1] - v[i]) * ((p - at[i]) / (at[i + 1] - at[i]));
  }
  return 0;
}

// ---------- Himalaya (DLN .hm-bg) ----------

export const HM = {
  topRatio: 2303 / 984,
  botRatio: 1450 / 984,
  fill: '#668a58',
  star: '#fffbe8',
  cloud: 'rgba(255,255,255,0.55)',
  bird: '#2f3a2b',
  /** DLN min-height: width × 3.8130 + 296 (with the 96 px tab space Parn's page does not have, 200 here). */
  pageRatio: 3.813,
  pageExtra: 200,
  /** DLN .forest is hidden but keeps its height on Himalaya: the picture shows through. */
  gap: 370,
  /** DLN .theme-end: room at the page end so the bottom picture shows (width × 1.4736 × 0.97). */
  endRatio: 1.4736 * 0.97,
} as const;
/** DLN STARS: left %, top % of the top picture, delay s, length s (hmTwinkle 4 s). */
export const HM_STARS: readonly (readonly [number, number, number, number])[] = [
  [33.4, 4.92, -3.3, 3.2], [53.4, 10.51, -0.3, 4.5], [6.5, 12.27, -0.3, 3.3], [42.9, 22.5, -0.6, 3.7],
  [62.0, 25.64, -2.9, 4.2], [94.8, 2.21, -4.3, 3.9], [16.6, 4.06, -1.5, 5.4], [20.0, 16.12, -3.2, 4.1],
  [54.5, 2.63, -0.3, 3.6], [67.0, 12.12, -1.6, 4.8], [45.6, 8.79, -4.0, 5.1], [25.9, 15.94, -2.6, 5.6],
  [71.6, 8.49, -4.9, 3.4], [42.3, 20.69, -0.8, 4.5], [6.7, 18.37, -3.8, 4.7], [85.3, 9.16, -3.5, 4.8],
];
/** DLN .hm-cloud: top % of the top picture, width %, seconds across (hmDrift), delay, opacity. */
export const HM_CLOUDS = [
  { top: 56.45, width: 46, dur: 48, delay: 0, opacity: 1 },
  { top: 60.36, width: 34, dur: 66, delay: -30, opacity: 0.8 },
] as const;
/** DLN .hm-birds: top % of the top picture, 16 % wide, 26 s across. */
export const HM_BIRDS = { top: 68.61, width: 16, dur: 26 } as const;
export const HM_BIRD_PATHS = ['M2 8 Q7 2 12 8 Q17 2 22 8', 'M28 16 Q32 11 36 16 Q40 11 44 16', 'M46 6 Q49 2 52 6 Q55 2 58 6'] as const;
/** hmTwinkle: opacity 0.15 to 1 and scale 0.7 to 1.15, and back. */
export function twinkleAt(p: number): { opacity: number; scale: number } {
  'worklet';
  const k = 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  return { opacity: 0.15 + 0.85 * k, scale: 0.7 + 0.45 * k };
}
/** hmDrift: a cloud moves from -120 % to 320 % of its own width. hmFly: the birds from -30 % to 720 %. */
export const HM_DRIFT = { from: -1.2, to: 3.2 } as const;
export const HM_FLY = { from: -0.3, to: 7.2 } as const;

/** DLN art.svg.tsx Kite, drawn over the bottom picture (viewBox 984 × 1450), standing still. */
export const KITE_SVG =
  '<svg viewBox="0 0 984 1450" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">' +
  '<path d="M829 215 Q848 176 862 134" fill="none" stroke="#efe8d8" stroke-width="1.6" opacity="0.9"/>' +
  '<g transform="translate(862 132) scale(1.55) translate(-862 -132)">' +
  '<path d="M862 132 C858 150 870 160 862 176 C854 192 868 202 860 218" fill="none" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/>' +
  '<path d="M862 62 L896 98 L862 134 L828 98Z" fill="#d6336c"/>' +
  '<path d="M862 62 L896 98 L862 98Z" fill="#f2c14e"/>' +
  '<path d="M862 98 L828 98 L862 134Z" fill="#f2c14e"/>' +
  '<path d="M862 62 L862 134 M832 94 Q862 82 892 94" fill="none" stroke="#6b2a2a" stroke-width="2"/>' +
  '<path d="M856 134 L862 144 L868 134Z" fill="#d6336c"/>' +
  '</g></svg>';

// ---------- Volcano (DLN .theme-bg) ----------

export const VOL = {
  topRatio: 1466 / 1080,
  midRatio: 3111 / 1080,
  botRatio: 1717 / 1080,
  lava: '#ff6a1a',
  /** lvBreathe: 0.12 to 0.5 and back over 3.2 s. */
  breatheS: 3.2,
  puff: 'rgba(150,140,135,0.5)',
  /** lvRise 7 s, three puffs 2.3 s apart, from the crater at 75.8 %, 50.9 % of the top picture. */
  puffS: 7,
  puffAt: { left: 75.8, top: 50.9, width: 15 },
  core: { left: 50, top: 87.2, width: 80, ratio: 1.3, inner: 'rgba(255,235,150,0.55)', outer: 'rgba(255,160,40,0.2)', dur: 3.4 },
  mold: { left: 33.4, top: 64.7, width: 34, ratio: 1, inner: 'rgba(255,200,90,0.45)', outer: 'rgba(255,120,30,0.15)', dur: 1.7 },
  ember: '#ffb347',
  emberGlow: '#ff7a1a',
  /** lvEmber 2.6 s: four embers rise 110 px and drift 18 px left. */
  emberS: 2.6,
  embers: [{ left: 32, delay: 0 }, { left: 34.5, delay: -0.9 }, { left: 31, delay: -1.7 }, { left: 35.5, delay: -2.2 }],
  /** DLN min-height: width × 5.8278 (+ 96 px tab space, left out here). */
  pageRatio: 5.8278,
  gap: 330,
  /** DLN .theme-end (width × 1.5898 × 0.64). */
  endRatio: 1.5898 * 0.64,
} as const;

export function breatheAt(p: number): number {
  'worklet';
  return 0.12 + 0.38 * (0.5 - 0.5 * Math.cos(p * 2 * Math.PI));
}
/** lvPulse: opacity 0.45 to 1, scale 0.96 to 1.05. */
export function pulseAt(p: number): { opacity: number; scale: number } {
  'worklet';
  const k = 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  return { opacity: 0.45 + 0.55 * k, scale: 0.96 + 0.09 * k };
}
/** lvRise: scale 0.5 to 2.2, up 520 % of its size and 6 % left; fades in by 15 %, out by the end. */
export function puffAt(p: number): { opacity: number; scale: number; dx: number; dy: number } {
  'worklet';
  const opacity = p < 0.15 ? 0.65 * (p / 0.15) : 0.65 * (1 - (p - 0.15) / 0.85);
  return { opacity, scale: 0.5 + 1.7 * p, dx: -0.06 * p, dy: -5.2 * p };
}
/** lvEmber: in by 12 %, then up 110 px and 18 px left while fading. */
export function emberAt(p: number): { opacity: number; dx: number; dy: number } {
  'worklet';
  const opacity = p < 0.12 ? p / 0.12 : 1 - (p - 0.12) / 0.88;
  return { opacity, dx: -18 * p, dy: -110 * p };
}

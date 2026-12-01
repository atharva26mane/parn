// Home scene colours. Kept apart from palettes.ts because the widget shares that file.
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export type SceneTokens = {
  /** Soft translucent card colour over the picture. Text must stay readable on it over any picture. */
  glass: string;
  /** Wash over the scene picture, by time of day. */
  overlay: Record<TimeOfDay, string>;
};

export const lightScene: SceneTokens = {
  glass: 'rgba(255,255,255,0.97)',
  overlay: { morning: 'rgba(255,214,150,0.22)', afternoon: 'rgba(255,255,255,0.10)', evening: 'rgba(255,140,90,0.28)', night: 'rgba(10,20,50,0.45)' },
};
export const darkScene: SceneTokens = {
  glass: 'rgba(29,50,42,0.92)',
  overlay: { morning: 'rgba(10,20,30,0.45)', afternoon: 'rgba(10,20,30,0.40)', evening: 'rgba(30,10,20,0.55)', night: 'rgba(0,5,20,0.65)' },
};
// High contrast: opaque cards, so nothing depends on the picture.
export const contrastLightScene: SceneTokens = { glass: '#FFFFFF', overlay: lightScene.overlay };
export const contrastDarkScene: SceneTokens = { glass: '#101010', overlay: darkScene.overlay };

/** Which part of the day it is, for the greeting and the scene wash. Uses the clock, not the 4 AM day rule. */
export function timeOfDay(d: Date): TimeOfDay {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

type Rgb = [number, number, number];
function parse(color: string): { rgb: Rgb; a: number } {
  if (color.startsWith('#')) {
    const n = parseInt(color.slice(1), 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], a: 1 };
  }
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) throw new Error(`bad colour ${color}`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: m[4] === undefined ? 1 : Number(m[4]) };
}
function luminance([r, g, b]: Rgb): number {
  const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** WCAG contrast ratio of `text` on `bg`. `bg` may be translucent: it is laid over `behind`. */
export function contrastRatio(text: string, bg: string, behind: string = '#FFFFFF'): number {
  const b = parse(bg);
  const under = parse(behind).rgb;
  const mixed = b.rgb.map((c, i) => c * b.a + under[i] * (1 - b.a)) as Rgb;
  const l1 = luminance(parse(text).rgb);
  const l2 = luminance(mixed);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

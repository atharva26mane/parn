// Home hero scene, ported from Daily Log Next (src/lib/home/hero.ts, old index.html home-hero ~13159-13268).
// The landscape is the same SVG, cut into still layers (drawn with SvgXml) and the moving parts between them
// (twinkling stars, mist, fireflies, clouds, lava glow, smoke, embers), which HeroScene.tsx animates.
import { C } from '../dln/design/jsPalette';

/** DLN's hero text shadow colour (rgba 0,0,0,.45). */
export const HERO_TEXT_SHADOW = 'rgba(0,0,0,0.45)';

export type HeroTheme = 'forest' | 'volcano' | 'himalaya';

export type HeroPart = 'dawn' | 'day' | 'dusk' | 'night';

/** Part of day for the hero: dawn 5-7.5, day 7.5-17, dusk 17-19.5, else night. */
export function heroPart(now: Date): HeroPart {
  const h = now.getHours() + now.getMinutes() / 60;
  return h >= 5 && h < 7.5 ? 'dawn' : h >= 7.5 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night';
}

/** Seeded random, so the scene looks the same each draw. */
export function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function pine(x: number, base: number, h: number, fill: string): string {
  const w = h * 0.42;
  const t = base - h;
  let p = 'M' + x + ' ' + t;
  p +=
    ' L' +
    (x + w * 0.5) +
    ' ' +
    (t + h * 0.34) +
    ' L' +
    (x + w * 0.24) +
    ' ' +
    (t + h * 0.34) +
    ' L' +
    (x + w * 0.72) +
    ' ' +
    (t + h * 0.66) +
    ' L' +
    (x + w * 0.32) +
    ' ' +
    (t + h * 0.66) +
    ' L' +
    (x + w) +
    ' ' +
    (base - h * 0.06);
  p +=
    ' L' +
    (x - w) +
    ' ' +
    (base - h * 0.06) +
    ' L' +
    (x - w * 0.32) +
    ' ' +
    (t + h * 0.66) +
    ' L' +
    (x - w * 0.72) +
    ' ' +
    (t + h * 0.66) +
    ' L' +
    (x - w * 0.24) +
    ' ' +
    (t + h * 0.34) +
    ' L' +
    (x - w * 0.5) +
    ' ' +
    (t + h * 0.34) +
    'Z';
  return (
    '<path d="' +
    p +
    '" fill="' +
    fill +
    '"/><rect x="' +
    (x - h * 0.025) +
    '" y="' +
    (base - h * 0.08) +
    '" width="' +
    h * 0.05 +
    '" height="' +
    h * 0.1 +
    '" fill="' +
    fill +
    '"/>'
  );
}

function row(seed: number, n: number, base: number, hMin: number, hMax: number, fill: string): string {
  const r = seededRandom(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = -10 + (i + r() * 0.8) * (420 / n);
    s += pine(Math.round(x), base + r() * 6, hMin + r() * (hMax - hMin), fill);
  }
  return s;
}

/** [top, middle, bottom] gradient stops per theme and part of day. */
export const HERO_SKY: Record<HeroTheme, Record<HeroPart, readonly [string, string, string]>> = {
  forest: {
    dawn: [C.c_6f8fa8, C.c_d9b48f, C.c_f3d3a8],
    day: [C.c_8fc3d6, C.c_bfe0dc, C.c_e3efd9],
    dusk: [C.c_2f2c4a, C.c_8d5a6e, C.c_e59a6c],
    night: [C.c_121b2b, C.c_26384a, C.c_3f5560],
  },
  volcano: {
    dawn: [C.c_2a1620, C.c_7a3a2c, C.c_e08a4a],
    day: [C.c_3b2a2e, C.c_8a4a34, C.c_d98a52],
    dusk: [C.c_1d1018, C.c_5a2226, C.c_d4643a],
    night: [C.c_0d080b, C.c_2a1216, C.c_5c2018],
  },
  himalaya: {
    dawn: [C.c_5b6f9a, C.c_d7a4a0, C.c_f6d4b0],
    day: [C.c_5f9bd8, C.c_a6cbee, C.c_e2eef9],
    dusk: [C.c_2b2f55, C.c_8a6a8e, C.c_e9a98a],
    night: [C.c_0f1830, C.c_22355a, C.c_3d5578],
  },
};

/**
 * The moving parts of the scene (DLN's hs-* classes, animated in 14-home-hero-css.css). SvgXml can't run CSS
 * animations, so HeroScene.tsx draws these with Reanimated; `xml` is each one's markup in the old string.
 * `delay` is the CSS animation-delay in seconds (negative: the loop starts that far in).
 */
export type HeroFx =
  | { k: 'tw'; cx: number; cy: number; r: number; delay: number; xml: string }
  | { k: 'ff'; cx: number; cy: number; delay: number; xml: string }
  | { k: 'mist'; x: number; y: number; w: number; h: number; xml: string }
  | { k: 'cloud'; cx: number; cy: number; rx: number; ry: number; opacity: number; delay: number; xml: string }
  | { k: 'glowE'; cx: number; cy: number; rx: number; ry: number; xml: string }
  | { k: 'glowP'; d: string; pts: number[]; stroke: string; width: number; opacity: number; delay: number; xml: string }
  | { k: 'smoke'; cx: number; cy: number; r: number; delay: number; xml: string }
  | { k: 'ember'; cx: number; cy: number; delay: number; xml: string };

/** The scene from back to front: still SVG layers with the moving parts between them, so each sits at its old depth. */
export type HeroLayer = { kind: 'svg'; body: string } | { kind: 'fx'; fx: HeroFx[] };

function stars(seed: number, n: number, maxY: number): HeroFx[] {
  const r = seededRandom(seed);
  const out: HeroFx[] = [];
  for (let i = 0; i < n; i++) {
    const cx = Math.round(r() * 400);
    const cy = Math.round(r() * maxY);
    const rad = (0.6 + r() * 1.1).toFixed(1);
    const d = (r() * 3.4).toFixed(1);
    out.push({ k: 'tw', cx, cy, r: Number(rad), delay: -Number(d), xml: '<circle class="hs-tw" cx="' + cx + '" cy="' + cy + '" r="' + rad + '" fill="' + C.c_fff + '" style="animation-delay:-' + d + 's"/>' });
  }
  return out;
}

/** "M216 112 Q210 140 ..." as its numbers, for scaling the lava paths about their middle. */
export function pathPoints(d: string): number[] {
  return (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
}

/** The defs and opening tag every layer shares. */
function heroHead(th: HeroTheme, pt: HeroPart): string {
  const c = HERO_SKY[th][pt];
  const id = 'hs' + th + pt;
  return (
    '<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="' +
    id +
    'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' +
    c[0] +
    '"/><stop offset=".6" stop-color="' +
    c[1] +
    '"/><stop offset="1" stop-color="' +
    c[2] +
    '"/></linearGradient>' +
    '<radialGradient id="' +
    id +
    'r"><stop offset="0" stop-color="' +
    C.c_fff +
    '" stop-opacity=".55"/><stop offset="1" stop-color="' +
    C.c_fff +
    '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="' +
    id +
    'l"><stop offset="0" stop-color="' +
    C.c_ffb347 +
    '" stop-opacity=".95"/><stop offset=".5" stop-color="' +
    C.c_ff6a2a +
    '" stop-opacity=".45"/><stop offset="1" stop-color="' +
    C.c_ff4a1a +
    '" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="' +
    id +
    'm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' +
    C.c_fff +
    '" stop-opacity="0"/><stop offset=".5" stop-color="' +
    C.c_fff +
    '" stop-opacity=".22"/><stop offset="1" stop-color="' +
    C.c_fff +
    '" stop-opacity="0"/></linearGradient></defs>'
  );
}

/** The hero scene as layers, back to front (old `scene(th, pt)` cut where the moving parts sit). */
export function heroLayers(th: HeroTheme, pt: HeroPart): HeroLayer[] {
  const night = pt === 'night';
  const id = 'hs' + th + pt;
  const out: HeroLayer[] = [];
  let s = '<rect width="400" height="250" fill="url(#' + id + 'g)"/>';
  const svg = () => {
    if (s) out.push({ kind: 'svg', body: s });
    s = '';
  };
  const fx = (list: HeroFx[]) => {
    if (!list.length) return;
    svg();
    out.push({ kind: 'fx', fx: list });
  };
  const dark = night || pt === 'dusk';
  if (dark) fx(stars(th.length * 7 + 3, night ? 46 : 16, 120));
  const sun: [string, number, number] =
    pt === 'day'
      ? [C.c_fff7dc, 300, 58]
      : pt === 'dawn'
        ? [C.c_ffe3b0, 92, 150]
        : pt === 'dusk'
          ? [C.c_ffd09a, 316, 150]
          : [C.c_f4f1e6, 300, 64];
  s +=
    '<circle cx="' +
    sun[1] +
    '" cy="' +
    sun[2] +
    '" r="46" fill="url(#' +
    id +
    'r)"/><circle cx="' +
    sun[1] +
    '" cy="' +
    sun[2] +
    '" r="' +
    (night ? 17 : 20) +
    '" fill="' +
    sun[0] +
    '"/>';
  if (th === 'forest') {
    s +=
      '<path d="M0 170 Q60 140 120 158 T240 150 T400 160 V250 H0Z" fill="' +
      (dark ? C.c_2c4150 : C.c_8fb6a6) +
      '" opacity=".75"/>';
    s += row(11, 14, 196, 50, 74, dark ? C.c_2b4048 : C.c_6e9c88);
    fx([{ k: 'mist', x: -40, y: 176, w: 480, h: 30, xml: '<rect class="hs-mist" x="-40" y="176" width="480" height="30" fill="url(#' + id + 'm)"/>' }]);
    s += row(23, 9, 240, 78, 120, dark ? C.c_15232a : C.c_2f5c4a);
    s += row(37, 6, 262, 110, 150, dark ? C.c_0c171b : C.c_21443a);
    if (night) {
      const r = seededRandom(5);
      const flies: HeroFx[] = [];
      for (let i = 0; i < 10; i++) {
        const cx = Math.round(20 + r() * 360);
        const cy = Math.round(170 + r() * 60);
        const d = (r() * 6).toFixed(1);
        flies.push({ k: 'ff', cx, cy, delay: -Number(d), xml: '<circle class="hs-ff" cx="' + cx + '" cy="' + cy + '" r="1.6" fill="' + C.c_ffe98a + '" style="animation-delay:-' + d + 's"/>' });
      }
      fx(flies);
    }
  } else if (th === 'volcano') {
    s +=
      '<path d="M0 200 Q80 176 150 190 L190 120 Q206 104 222 106 Q238 104 252 120 L300 186 Q350 176 400 186 V250 H0Z" fill="' +
      (night ? C.c_1e1215 : C.c_2b1a1c) +
      '"/>';
    const lava1 = 'M216 112 Q210 140 198 160 Q192 176 182 190';
    const lava2 = 'M230 112 Q236 136 246 152';
    const list: HeroFx[] = [
      { k: 'glowE', cx: 222, cy: 110, rx: 46, ry: 26, xml: '<ellipse class="hs-glow" cx="222" cy="110" rx="46" ry="26" fill="url(#' + id + 'l)"/>' },
      { k: 'glowP', d: lava1, pts: pathPoints(lava1), stroke: C.c_ff7a2f, width: 3, opacity: 0.85, delay: 0, xml: '<path class="hs-glow" d="' + lava1 + '" stroke="' + C.c_ff7a2f + '" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/>' },
      { k: 'glowP', d: lava2, pts: pathPoints(lava2), stroke: C.c_ff9a3d, width: 2.4, opacity: 1, delay: -1.2, xml: '<path class="hs-glow" d="' + lava2 + '" stroke="' + C.c_ff9a3d + '" stroke-width="2.4" fill="none" stroke-linecap="round" style="animation-delay:-1.2s"/>' },
    ];
    const sr = seededRandom(9);
    for (let k = 0; k < 4; k++) {
      const d = (k * 2.2).toFixed(1);
      list.push({ k: 'smoke', cx: 214 + k * 6, cy: 96, r: 12 + k * 3, delay: -Number(d), xml: '<circle class="hs-smoke" cx="' + (214 + k * 6) + '" cy="96" r="' + (12 + k * 3) + '" fill="' + C.c_6a5a5e + '" style="animation-delay:-' + d + 's"/>' });
    }
    for (let e = 0; e < 8; e++) {
      const cx = Math.round(205 + sr() * 36);
      const cy = Math.round(104 + sr() * 10);
      const d = (sr() * 5).toFixed(1);
      list.push({ k: 'ember', cx, cy, delay: -Number(d), xml: '<circle class="hs-ember" cx="' + cx + '" cy="' + cy + '" r="1.3" fill="' + C.c_ffb35a + '" style="animation-delay:-' + d + 's"/>' });
    }
    fx(list);
    s += '<path d="M0 220 Q70 200 140 214 T280 208 T400 214 V250 H0Z" fill="' + C.c_120a0c + '"/>';
  } else {
    const snow = dark ? C.c_dfe7f2 : C.c_f7fbff;
    const rock = dark ? C.c_4a5d7c : C.c_8ea6c4;
    const shade = dark ? C.c_384a66 : C.c_6f88a8;
    s +=
      '<path d="M-10 190 L60 108 L92 136 L140 84 L190 150 L236 98 L290 160 L330 120 L410 186 V250 H-10Z" fill="' +
      rock +
      '" opacity=".9"/>';
    s +=
      '<path d="M60 108 L72 122 L66 124 L78 136 L92 136 Z M140 84 L156 104 L148 106 L162 120 L150 120 L128 100 Z M236 98 L250 114 L242 116 L256 130 L226 110 Z M330 120 L342 132 L336 134 L350 146 Z" fill="' +
      snow +
      '"/>';
    const o1 = dark ? '.18' : '.6';
    const o2 = dark ? '.14' : '.5';
    fx([
      { k: 'cloud', cx: 110, cy: 120, rx: 56, ry: 9, opacity: Number(o1), delay: 0, xml: '<ellipse class="hs-cloud" cx="110" cy="120" rx="56" ry="9" fill="' + C.c_fff + '" opacity="' + o1 + '"/>' },
      { k: 'cloud', cx: 300, cy: 146, rx: 46, ry: 7, opacity: Number(o2), delay: -14, xml: '<ellipse class="hs-cloud" cx="300" cy="146" rx="46" ry="7" fill="' + C.c_fff + '" opacity="' + o2 + '" style="animation-delay:-14s"/>' },
    ]);
    s += '<path d="M-10 214 L50 168 L104 200 L170 150 L236 204 L300 166 L410 214 V250 H-10Z" fill="' + shade + '"/>';
    s +=
      '<path d="M50 168 L62 178 L56 180 L68 190 L44 176 Z M170 150 L184 162 L176 164 L190 176 L160 160 Z M300 166 L312 176 L306 178 L318 188 L290 174 Z" fill="' +
      snow +
      '" opacity=".9"/>';
    s += row(41, 12, 252, 26, 40, dark ? C.c_16233a : C.c_2a4258);
  }
  svg();
  return out;
}

/** One still layer as a whole SVG document (each layer carries the shared defs). */
export function layerXml(th: HeroTheme, pt: HeroPart, body: string): string {
  return heroHead(th, pt) + body + '</svg>';
}

/** The hero landscape as one SVG string (old `scene(th, pt)`), byte for byte, moving parts included. */
export function heroScene(th: HeroTheme, pt: HeroPart): string {
  const body = heroLayers(th, pt)
    .map((l) => (l.kind === 'svg' ? l.body : l.fx.map((f) => f.xml).join('')))
    .join('');
  return heroHead(th, pt) + body + '</svg>';
}

/** Short date on the hero: "Sat 12 Dec" in the app's language. */
export function heroDate(now: Date, lang: string): string {
  return now.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Day number for the proverb: the local date of (now - 5 h), counted in days since 1970-01-01. The proverb changes at 5 AM. */
export function proverbDay(nowMs: number): number {
  const d = new Date(nowMs - 5 * 3600 * 1000);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** Which of the proverbs shows today. */
export function proverbIndex(nowMs: number, count: number): number {
  return count > 0 ? proverbDay(nowMs) % count : 0;
}

/** Greeting on the hero, sentence case with no name or full stop, like Daily Log Next. */
export function heroGreetingKey(now: Date): 'morning' | 'afternoon' | 'evening' | 'night' {
  const h = now.getHours();
  return h < 4 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
}

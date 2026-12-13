// Colour values shared by the app and the home screen widget. Change them here only.
// They are copied from Daily Log's design kit (design/tokens.css on its ui/design-system branch),
// so both apps look the same. Role names match Daily Log's (--bg is bg, --text-2 is text2, and so on).
// To update: copy the new tokens.css over docs/design/daily-log-tokens.css, run
// npx jest src/theme/dailyLog.test.ts, and change the values below until it passes.

export type ThemeName = "forest" | "volcano" | "himalaya";
export const THEME_NAMES: readonly ThemeName[] = [
  "forest",
  "volcano",
  "himalaya",
];

/** One theme in one mode, with Daily Log's role names. */
type Roles = {
  bg: string; // the page
  surface: string; // cards
  surface2: string; // a quiet fill (chips, inputs, segmented tracks)
  surfacePress: string; // a quiet fill while pressed
  text: string;
  text2: string; // secondary text
  text3: string; // captions, hints
  accent: string; // the theme colour and the one main action
  onAccent: string;
  accentPress: string;
  accentSoft: string;
  line: string; // dividers and outlines
  good: string;
  warn: string;
  bad: string;
  water: string;
  waterSoft: string;
  overlay: string; // behind sheets
};

/** Shared by all themes: category dots, soft status fills, card edge and shadows. */
type Shared = {
  catFood: string;
  catMeds: string;
  catMove: string;
  catSleep: string;
  catMood: string;
  catBody: string;
  cardEdge: string;
  goodSoft: string;
  warnSoft: string;
  badSoft: string;
  sh1: string; // soft shadow for cards
  sh2: string; // deeper shadow for the tab bar, sheet, toast and + button
};

export type Palette = Roles &
  Shared & {
    catWater: string;
    knob: string; // switch and slider knob
    // Older names kept so screens built before the redesign keep working. Each one points at a role above.
    background: string;
    surfaceAlt: string;
    muted: string;
    border: string;
    primary: string;
    onPrimary: string;
    success: string;
    warning: string;
    danger: string;
    offline: string;
    warm: string;
    scrim: string;
  };

const THEMES: Record<ThemeName, { light: Roles; dark: Roles }> = {
  forest: {
    light: {
      bg: "#f2f0e6",
      surface: "#fdfcf6",
      surface2: "#e9e7da",
      surfacePress: "#e0dece",
      text: "#24301f",
      text2: "#56634d",
      text3: "#7d8873",
      accent: "#40513b",
      onAccent: "#fdfcf6",
      accentPress: "#33422f",
      accentSoft: "#e1e8d4",
      line: "#dcd9cb",
      good: "#3f7f46",
      warn: "#a8551d",
      bad: "#a8392f",
      water: "#3f7891",
      waterSoft: "#dce9ee",
      overlay: "rgba(20, 26, 18, 0.42)",
    },
    dark: {
      bg: "#121811",
      surface: "#1c241a",
      surface2: "#283226",
      surfacePress: "#323d2f",
      text: "#eef0e4",
      text2: "#b3bea6",
      text3: "#838e78",
      accent: "#a6c793",
      onAccent: "#16200f",
      accentPress: "#93b880",
      accentSoft: "#2b3a27",
      line: "#313c2e",
      good: "#8fc48f",
      warn: "#e5a066",
      bad: "#ec8577",
      water: "#8cc3da",
      waterSoft: "#1d3440",
      overlay: "rgba(0, 0, 0, 0.6)",
    },
  },
  volcano: {
    light: {
      bg: "#f6eee7",
      surface: "#fffaf5",
      surface2: "#f0e3d8",
      surfacePress: "#e8d7c9",
      text: "#2a1a12",
      text2: "#6b4a38",
      text3: "#977b6b",
      accent: "#c24d12",
      onAccent: "#fffaf5",
      accentPress: "#a8410e",
      accentSoft: "#fbe0cf",
      line: "#e9d9cc",
      good: "#3d7a47",
      warn: "#a86a12",
      bad: "#b3362b",
      water: "#2d7aa0",
      waterSoft: "#dcebf2",
      overlay: "rgba(31, 18, 12, 0.42)",
    },
    dark: {
      bg: "#150d0a",
      surface: "#21150f",
      surface2: "#2e1f17",
      surfacePress: "#3a281e",
      text: "#ffeadb",
      text2: "#d9b8a0",
      text3: "#9c7f6d",
      accent: "#ff7a2f",
      onAccent: "#1f120c",
      accentPress: "#e8641a",
      accentSoft: "#3f2316",
      line: "#3b2a20",
      good: "#8fd19e",
      warn: "#ffb347",
      bad: "#ff7f6e",
      water: "#6cc3ef",
      waterSoft: "#15313e",
      overlay: "rgba(0, 0, 0, 0.65)",
    },
  },
  himalaya: {
    light: {
      bg: "#edf0f3",
      surface: "#ffffff",
      surface2: "#e2e7ed",
      surfacePress: "#d5dce5",
      text: "#1b2633",
      text2: "#4b5a6b",
      text3: "#7a8796",
      accent: "#2f5f8a",
      onAccent: "#ffffff",
      accentPress: "#254d71",
      accentSoft: "#dae5f0",
      line: "#d6dde5",
      good: "#4a7a41",
      warn: "#a8621c",
      bad: "#b23b3b",
      water: "#17809c",
      waterSoft: "#d6ecf1",
      overlay: "rgba(14, 22, 32, 0.42)",
    },
    dark: {
      bg: "#0e141c",
      surface: "#17202b",
      surface2: "#212c39",
      surfacePress: "#2b3847",
      text: "#e8eef5",
      text2: "#a8b6c5",
      text3: "#76848f",
      accent: "#8fbbe1",
      onAccent: "#0e1a26",
      accentPress: "#7aa8d0",
      accentSoft: "#1f3347",
      line: "#2a3646",
      good: "#8fc884",
      warn: "#e7a866",
      bad: "#f08a8a",
      water: "#6fd0e6",
      waterSoft: "#123440",
      overlay: "rgba(0, 0, 0, 0.6)",
    },
  },
};

const SHARED: { light: Shared; dark: Shared } = {
  light: {
    catFood: "#b7791f",
    catMeds: "#8a4fb0",
    catMove: "#2f8a5b",
    catSleep: "#4f5fb8",
    catMood: "#c0507a",
    catBody: "#8a6a4a",
    cardEdge: "transparent",
    goodSoft: "#e2efdf",
    warnSoft: "#f7e8d3",
    badSoft: "#f6dfdb",
    sh1: "0 1px 2px rgba(20, 24, 18, 0.05), 0 2px 8px rgba(20, 24, 18, 0.05)",
    sh2: "0 4px 12px rgba(20, 24, 18, 0.08), 0 12px 32px rgba(20, 24, 18, 0.1)",
  },
  dark: {
    catFood: "#e9b25c",
    catMeds: "#c59be0",
    catMove: "#7fd2a4",
    catSleep: "#a2adf0",
    catMood: "#ef9cbc",
    catBody: "#d2b18f",
    cardEdge: "rgba(255, 255, 255, 0.06)",
    goodSoft: "#1d3320",
    warnSoft: "#3a2a14",
    badSoft: "#3d1c19",
    sh1: "0 1px 2px rgba(0, 0, 0, 0.35), 0 2px 8px rgba(0, 0, 0, 0.25)",
    sh2: "0 4px 12px rgba(0, 0, 0, 0.4), 0 12px 32px rgba(0, 0, 0, 0.45)",
  },
};

function withAliases(r: Roles & Shared, dark: boolean): Palette {
  return {
    ...r,
    catWater: r.water,
    knob: dark ? r.text : r.surface,
    background: r.bg,
    surfaceAlt: r.surface2,
    muted: r.text2,
    border: r.line,
    primary: r.accent,
    onPrimary: r.onAccent,
    success: r.good,
    warning: r.warn,
    danger: r.bad,
    offline: r.text3,
    warm: r.warn,
    scrim: r.overlay,
  };
}

export function makePalette(name: ThemeName, dark: boolean): Palette {
  const mode = dark ? "dark" : "light";
  return withAliases({ ...THEMES[name][mode], ...SHARED[mode] }, dark);
}

/** High contrast keeps the theme accent but pushes text and lines to full strength. Parn only, Daily Log has no such mode. */
export function contrastPalette(p: Palette, dark: boolean): Palette {
  const r: Roles & Shared = dark
    ? {
        ...p,
        bg: "#000000",
        surface: "#101010",
        surface2: "#1A1A1A",
        surfacePress: "#262626",
        text: "#FFFFFF",
        text2: "#FFFFFF",
        text3: "#E6E6E6",
        line: "#FFFFFF",
        cardEdge: "#FFFFFF",
      }
    : {
        ...p,
        bg: "#FFFFFF",
        surface: "#FFFFFF",
        surface2: "#F0F0F0",
        surfacePress: "#E0E0E0",
        text: "#000000",
        text2: "#1A1A1A",
        text3: "#2E2E2E",
        line: "#000000",
        cardEdge: "#000000",
      };
  return withAliases(r, dark);
}

export const lightPalette: Palette = makePalette("forest", false);
export const darkPalette: Palette = makePalette("forest", true);

/**
 * The 4 urine levels (very light to very dark), taken from Daily Log's urine chart. These are data colours, the same
 * in every theme, like a chart's: the control around them (surface, border, text, ring) uses theme colours.
 */
export const URINE_SWATCHES = ["#f6f0c4", "#f1e38a", "#e2b93a", "#b8761d"] as const;

// Paper & Ink. Light is ported from the Lovable prototype; dark is its night version
// (warm near-black paper, cream ink, the gold lifted so it reads on dark).
export const palettes = {
  light: {
    paper: "#ede9e0",
    ink: "#2b2926",
    gold: "#a69b85",
    rule: "#ddd8cc",
    // Day box outlines: a touch firmer than rule lines.
    ruleStrong: "#cec6b4",
    card: "#faf7f0",
    muted: "#f5f0e8",
    mutedForeground: "#8b857a",
    destructive: "#c45c5c",
    burgundy: "#7d2a3a",
    // "Complete week": fill, outline, outline text, text on the fill.
    wineFill: "#7d2a3a",
    wineLine: "#7d2a3a",
    wineText: "#7d2a3a",
    onWine: "#ede9e0",
    white: "#ffffff",
    // Life-area swatches (Today colours) — soft, ink-friendly.
    sage: "#7f9a7a",
    sky: "#6f8fae",
    rose: "#b97a83",
    amber: "#c29a4e",
    lavender: "#8e80ad",
    terracotta: "#b5704f",
    slate: "#6f7a82",
  },
  dark: {
    paper: "#0f0d0b",
    ink: "#eee8dc",
    gold: "#c8b995",
    rule: "#35312b",
    ruleStrong: "#4a443b",
    card: "#1a1713",
    muted: "#221e19",
    mutedForeground: "#9d9587",
    destructive: "#de7b7b",
    burgundy: "#d98a98",
    // Deep claret on dark: quieter than a bright pink.
    wineFill: "#5e2230",
    wineLine: "#84394a",
    wineText: "#c08a95",
    onWine: "#ecccd2",
    white: "#ffffff",
    sage: "#9db896",
    sky: "#93b0cc",
    rose: "#d49aa2",
    amber: "#d9b56c",
    lavender: "#ad9fcb",
    terracotta: "#d08e6e",
    slate: "#9aa5ad",
  },
} as const;

export type ThemeName = keyof typeof palettes;
export type ColorName = keyof (typeof palettes)["light"];
export const COLOR_NAMES = Object.keys(palettes.light) as ColorName[];
/** Transparency suffixes used with alpha(); each gets a CSS variable on web. */
export const ALPHAS = ["18", "22", "4d", "55", "66", "80", "99", "B3", "f2"] as const;
export type Alpha = (typeof ALPHAS)[number];

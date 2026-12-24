// Paper & Ink. Light is ported from the Lovable prototype; dark is its night version
// (warm near-black paper, cream ink, the gold lifted so it reads on dark).
export const palettes = {
  light: {
    paper: "#ede9e0",
    ink: "#2b2926",
    gold: "#a69b85",
    // Calendar events without their own colour (vacation's dark theme gives them a soft rose).
    calendar: "#a69b85",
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
    calendar: "#c8b995",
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

/**
 * Colour-blind friendly (Settings → Accessibility). Swaps the colours that carry meaning for ones
 * that stay apart with red-green and blue-yellow colour blindness (based on the Okabe-Ito set),
 * and spreads their lightness so they differ even in greyscale. Paper, ink and gold stay.
 */
export const colorBlindOverrides = {
  light: {
    destructive: "#b34700",
    burgundy: "#6b2f00",
    wineFill: "#2f4f8f",
    wineLine: "#2f4f8f",
    wineText: "#2f4f8f",
    onWine: "#ffffff",
    sage: "#2e8b74",
    sky: "#3d78b0",
    rose: "#c06a9b",
    amber: "#d9a400",
    lavender: "#6c5aa8",
    terracotta: "#c45a14",
    slate: "#4f5a62",
  },
  dark: {
    destructive: "#ff9a4d",
    burgundy: "#ffb27a",
    wineFill: "#24406f",
    wineLine: "#4a74b8",
    wineText: "#9cbbe8",
    onWine: "#e3edfb",
    sage: "#4fc2a3",
    sky: "#6fb0ea",
    rose: "#e08fbf",
    amber: "#f2c94c",
    lavender: "#a597e0",
    terracotta: "#f08a45",
    slate: "#a8b3bb",
  },
} as const;

export type ThemeName = keyof typeof palettes;
export type ColorName = keyof (typeof palettes)["light"];
export const COLOR_NAMES = Object.keys(palettes.light) as ColorName[];
/** Transparency suffixes used with alpha(); each gets a CSS variable on web. */
export const ALPHAS = ["18", "22", "4d", "55", "66", "80", "99", "B3", "f2"] as const;
export type Alpha = (typeof ALPHAS)[number];

// Text size (Settings → Accessibility). Web: sets the root font size as a percentage, which every
// font size and line height follows (they're written in rem on web, see web-stubs/normalize-value.js).
// A percentage keeps the browser's own text-size setting in play: 115% of whatever it is.
// Saved on this device; applied before the app shows (scripts/pwa-head.mjs) so nothing jumps.
// Phones (native app) follow the phone's own text size instead.
import { Platform } from "react-native";

export type TextSize = "default" | "medium" | "large" | "xl" | "max";

export const TEXT_SIZES: { key: TextSize; label: string; pct: number }[] = [
  { key: "default", label: "Default", pct: 100 },
  { key: "medium", label: "Medium", pct: 115 },
  { key: "large", label: "Large", pct: 130 },
  { key: "xl", label: "Extra large", pct: 150 },
  { key: "max", label: "Maximum", pct: 200 },
];

export const TEXT_SIZE_KEY = "fp.textSize";
export const textSizeSupported = Platform.OS === "web";

const pctOf = (v: TextSize) => TEXT_SIZES.find((t) => t.key === v)?.pct ?? 100;
const isSize = (v: unknown): v is TextSize => TEXT_SIZES.some((t) => t.key === v);

export function getTextSize(): TextSize {
  if (!textSizeSupported) return "default";
  try {
    const v = localStorage.getItem(TEXT_SIZE_KEY);
    return isSize(v) ? v : "default";
  } catch {
    return "default";
  }
}

/** Root font size for a setting; "" (the browser's own) for Default. */
export const rootFontSize = (v: TextSize) => (v === "default" ? "" : `${pctOf(v)}%`);

export function applyTextSize(v: TextSize = getTextSize()) {
  if (!textSizeSupported || typeof document === "undefined") return;
  document.documentElement.style.fontSize = rootFontSize(v);
}

export function setTextSize(v: TextSize) {
  if (!textSizeSupported) return;
  try {
    if (v === "default") localStorage.removeItem(TEXT_SIZE_KEY);
    else localStorage.setItem(TEXT_SIZE_KEY, v);
  } catch {
    // private mode: still applies for this visit
  }
  applyTextSize(v);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("resize")); // re-check open dialogs
}

/**
 * A size that has to follow the text (e.g. "at most two lines" clamps): rem on web, so it grows
 * with the text size; plain pixels on phones.
 */
export const textPx = (n: number): number => (textSizeSupported ? (`${n / 16}rem` as unknown as number) : n);

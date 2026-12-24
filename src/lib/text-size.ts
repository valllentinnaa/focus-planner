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

/**
 * How much bigger than normal someone sees text right now: the browser's own text size × its zoom.
 * Desktop zoom shows as the window's outer width over its inner width; phones show pinch-zoom as
 * the visual viewport's scale. 1 = normal.
 */
export type ZoomEnv = { rootPx: number; outerWidth: number; innerWidth: number; finePointer: boolean; viewportScale: number };

export function readingScale(e: ZoomEnv): number {
  const font = e.rootPx > 0 ? e.rootPx / 16 : 1;
  const zoom = e.finePointer && e.outerWidth > 0 && e.innerWidth > 0 ? e.outerWidth / e.innerWidth : e.viewportScale || 1;
  // A side panel or dev tools can make the window wider than the page: ignore odd readings.
  const z = zoom >= 1 && zoom <= 5 ? zoom : 1;
  return font * z;
}

/** The text size to offer someone who reads at this scale; null below ~115%. */
export function suggestedTextSize(scale: number): TextSize | null {
  if (scale < 1.14) return null;
  const fit = [...TEXT_SIZES].reverse().find((t) => scale >= t.pct / 100 - 0.03);
  return fit && fit.key !== "default" ? fit.key : "medium";
}

/** Web: the text size to offer in setup, if they're zoomed in or use bigger browser text. */
export function detectTextSize(): TextSize | null {
  if (!textSizeSupported || typeof window === "undefined" || getTextSize() !== "default") return null;
  try {
    return suggestedTextSize(
      readingScale({
        rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
        outerWidth: window.outerWidth,
        innerWidth: window.innerWidth,
        finePointer: !!window.matchMedia?.("(pointer: fine)").matches,
        viewportScale: window.visualViewport?.scale ?? 1,
      }),
    );
  } catch {
    return null;
  }
}

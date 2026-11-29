/**
 * Where the app opens: on a phone (narrow screen), Today when the Today page is enabled; on a
 * computer (wide screen), always the Week. Otherwise the Week (scrolled to today's box).
 */
export const launchDestination = (dailyEnabled: boolean, wide = false): "week" | "today" => (dailyEnabled && !wide ? "today" : "week");

// The opening rule applies once per app launch, and only when the app actually opened on Week.
// Tapping "Week" later is navigation, not an opening, and must never bounce to Today.
// Reloading the page (or coming Back to it) isn't an opening either: you stay where you were.
let launchPath: string | null = null;
let claimed = false;

/** Called with the first screen shown after launch (later calls are ignored). */
export function noteLaunchPath(path: string) {
  if (launchPath === null) launchPath = path;
}

/** Web: was this page load a reload or back/forward (not a fresh open)? */
export function isReloadNavigation(): boolean {
  try {
    const nav = globalThis.performance?.getEntriesByType?.("navigation")?.[0] as { type?: string } | undefined;
    return nav?.type === "reload" || nav?.type === "back_forward";
  } catch {
    return false;
  }
}

/** True exactly once, and only if the app freshly launched on Week ("/") — not on a reload. */
export function claimLaunchOpening(reloaded = isReloadNavigation()) {
  if (claimed || launchPath !== "/") return false;
  if (reloaded) {
    claimed = true;
    return false;
  }
  claimed = true;
  return true;
}

/** Tests only. */
export function resetLaunchForTests() {
  launchPath = null;
  claimed = false;
}

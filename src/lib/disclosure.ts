// Open/closed state for a 12W project's actions.
// Closed by default. The › arrow opens it and keeps it open ("pinned"); a second click closes it.
// Resting on the goal — the pointer over it, or the cursor in it — for 2 s also opens it (not at
// once, so moving the mouse across the page doesn't flap lists open). It closes 5 s after you
// leave (unless pinned or something inside is being typed in).

export const OPEN_AFTER_MS = 2000;
export const CLOSE_AFTER_MS = 5000;

export type Disclosure = { open: boolean; pinned: boolean; hover: boolean; focus: boolean };
export type DisclosureEvent = "enter" | "leave" | "focus" | "blur" | "toggle" | "dwell" | "timeout";
/** What the caller should do with its timer: "wait" = open after 2 s, "start" = close after 5 s. */
export type TimerAction = "wait" | "start" | "cancel" | "none";

export const initialDisclosure: Disclosure = { open: false, pinned: false, hover: false, focus: false };

function arrive(next: Disclosure): { state: Disclosure; timer: TimerAction } {
  // Already open: stop any close countdown. Closed: open if you stay 2 s.
  return { state: next, timer: next.open ? "cancel" : "wait" };
}

function depart(next: Disclosure): { state: Disclosure; timer: TimerAction } {
  if (next.hover || next.focus) return { state: next, timer: "none" };
  if (!next.open) return { state: next, timer: "cancel" }; // left before the 2 s: never opens
  return { state: next, timer: next.pinned ? "none" : "start" };
}

export function disclose(st: Disclosure, ev: DisclosureEvent): { state: Disclosure; timer: TimerAction } {
  switch (ev) {
    case "enter":
      return arrive({ ...st, hover: true });
    case "focus":
      return arrive({ ...st, focus: true });
    case "leave":
      return depart({ ...st, hover: false });
    case "blur":
      return depart({ ...st, focus: false });
    case "dwell":
      return { state: st.hover || st.focus ? { ...st, open: true } : st, timer: "none" };
    case "toggle":
      // Pinned open → close. Otherwise (closed, or open from resting on it) → open and keep it open.
      return st.pinned
        ? { state: { ...st, open: false, pinned: false }, timer: "cancel" }
        : { state: { ...st, open: true, pinned: true }, timer: "cancel" };
    case "timeout":
      return {
        state: st.pinned || st.hover || st.focus ? st : { ...st, open: false },
        timer: "none",
      };
  }
}

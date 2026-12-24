// A 12W is 12 *completed* weeks, not 12 calendar weeks: a week you skip (never press "Complete
// week") doesn't count, so the cycle simply runs longer. The dates stay as a guide.
import { addWeeks, differenceInCalendarWeeks } from "date-fns";
import { fromISO, mondayOf, toISO } from "./dates";

export const CYCLE_WEEKS = 12;

/** The completed weeks (Mondays, ISO) that count for a cycle: on or after its first week. */
export const countedWeeks = (startISO: string, completed: string[]) =>
  [...new Set(completed)].filter((w) => w >= toISO(mondayOf(fromISO(startISO)))).sort();

const weeksBetween = (fromKey: string, toKey: string) => differenceInCalendarWeeks(fromISO(toKey), fromISO(fromKey), { weekStartsOn: 1 });

export type CycleWeek =
  | { kind: "before" } // before the cycle started
  | { kind: "week"; n: number } // week n of 12 (counted, or the one you're on / planning)
  | { kind: "extra"; n: number } // past 12 and the cycle isn't completed yet
  | { kind: "pending" } // last week, not completed yet (it still can be)
  | { kind: "skipped" }; // an older week you didn't complete: not counted

/**
 * Which week of the 12 a given week is. Completed weeks count in order; the current week and the
 * ones after it are numbered as if you complete each one; past weeks you didn't complete are skipped.
 */
export function cycleWeek(weekISO: string, startISO: string, completed: string[], currentISO: string): CycleWeek {
  if (!startISO || weekISO < toISO(mondayOf(fromISO(startISO)))) return { kind: "before" };
  const done = countedWeeks(startISO, completed);
  let n: number;
  const at = done.indexOf(weekISO);
  if (at >= 0) n = at + 1;
  else if (weekISO < currentISO) return weeksBetween(weekISO, currentISO) === 1 ? { kind: "pending" } : { kind: "skipped" };
  else {
    const before = done.filter((w) => w < weekISO).length;
    // Weeks from now until this one that aren't completed yet (this week included, if it isn't).
    const open = weekISO === currentISO ? 0 : weeksBetween(currentISO, weekISO) - done.filter((w) => w >= currentISO && w < weekISO).length;
    n = before + open + 1;
  }
  return n > CYCLE_WEEKS ? { kind: "extra", n } : { kind: "week", n };
}

/** "Week 4 of 12", "Not counted", "Extra week"; null before the cycle. */
export function cycleWeekLabel(w: CycleWeek): string | null {
  if (w.kind === "week") return `Week ${w.n} of ${CYCLE_WEEKS}`;
  if (w.kind === "extra") return "Extra week";
  if (w.kind === "pending") return "Not completed yet";
  if (w.kind === "skipped") return "Not counted";
  return null;
}

/** Weeks completed so far, and roughly when the 12th will be (completing one each week from now). */
export function cycleProgress(startISO: string, completed: string[], now: Date) {
  const done = countedWeeks(startISO, completed);
  const current = toISO(mondayOf(now));
  const left = Math.max(0, CYCLE_WEEKS - done.length);
  const thisWeekDone = done.includes(current);
  // The 12th week's Monday, if you complete this week (unless done) and every week after it.
  const lastWeek = left === 0 ? null : addWeeks(fromISO(current), thisWeekDone ? left : left - 1);
  return { done: done.length, left, lastWeek };
}

/** "Complete 12W": from your 11th week; red ("highlight") from your 12th. */
export function completeCycleButton(doneCount: number): "early" | "show" | "highlight" {
  if (doneCount >= CYCLE_WEEKS - 1) return "highlight";
  if (doneCount >= CYCLE_WEEKS - 2) return "show";
  // Earlier: still there (quiet), and it asks before finishing.
  return "early";
}

/** "Start 12W" turns red once the next plan has at least this many goals (all areas together). */
export const START_READY_GOALS = 5;

/** Week 1 of a new 12W: this week, or the coming one when starting on a Saturday or Sunday. */
export function firstWeekStart(now: Date): string {
  const monday = mondayOf(now);
  const weekend = now.getDay() === 6 || now.getDay() === 0;
  return toISO(weekend ? addWeeks(monday, 1) : monday);
}

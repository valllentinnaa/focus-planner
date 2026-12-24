// The end-of-week review (the celebration when you complete a week): when it's offered, and what it says.
import type { TaskRow } from "./database.types";
import { addDays } from "date-fns";
import { mondayOf, toISO } from "./dates";

/** The Monday a week before `weekStartISO`. */
export function weekBefore(weekStartISO: string): string {
  const d = new Date(`${weekStartISO}T12:00:00`);
  d.setDate(d.getDate() - 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * The "Complete week" button on the week you're looking at: hidden once that week is completed,
 * for weeks ahead and for older weeks; shown on this week; highlighted on Sunday, and on last week
 * if it was never completed (it's already the next week).
 */
export function completeWeekButton(now: Date, weekStartISO: string, currentWeekISO: string, completed: boolean): "hidden" | "show" | "highlight" {
  if (completed) return "hidden";
  if (weekStartISO === currentWeekISO) return now.getDay() === 0 ? "highlight" : "show";
  if (weekStartISO === weekBefore(currentWeekISO)) return "highlight";
  return "hidden";
}

/**
 * A quiet "Reopen week" in the same place, once a week is completed: only for this week and last
 * week (the latest you could have completed), in case something was forgotten.
 */
export function canReopenWeek(weekStartISO: string, currentWeekISO: string, completed: boolean): boolean {
  return completed && (weekStartISO === currentWeekISO || weekStartISO === weekBefore(currentWeekISO));
}

/** Opening the app: show last week first when it was planned (has items) but never completed — once a day. */
export function openOnLastWeek(lastWeekCompleted: boolean, lastWeekHasItems: boolean, shownOnISO: string | null, todayISO: string): boolean {
  return !lastWeekCompleted && lastWeekHasItems && shownOnISO !== todayISO;
}

export type WeekSummary = { done: number; total: number; open: number; perDay: number[]; doneTexts: string[]; doneItems: TaskRow[] };

/**
 * Count real items once: a multi-day list item counts through its days (not itself), and a
 * blank line doesn't count. perDay = things done on each day, Mon..Sun.
 */
export function weekSummary(tasks: TaskRow[], weekStartISO: string): WeekSummary {
  const parents = new Set(tasks.filter((t) => t.parent_id).map((t) => t.parent_id!));
  const items = tasks.filter((t) => t.text.trim() && !parents.has(t.id));
  const done = items.filter((t) => t.done);
  const start = new Date(`${weekStartISO}T12:00:00`).getTime();
  const perDay = Array.from({ length: 7 }, () => 0);
  for (const t of done) {
    if (!t.task_date) continue;
    const i = Math.round((new Date(`${t.task_date}T12:00:00`).getTime() - start) / 86_400_000);
    if (i >= 0 && i < 7) perDay[i]! += 1;
  }
  return { done: done.length, total: items.length, open: items.length - done.length, perDay, doneTexts: done.map((t) => t.text.trim()), doneItems: done };
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The few wins to show: what came from the 12W plan first (a placed habit, or a task matching a
 * 12W goal or action), then round the life areas — the first of each, then the second of each…
 */
export function pickHighlights(done: TaskRow[], twelveWeekTexts: string[], limit = 4): string[] {
  const plan = new Set(twelveWeekTexts.map(norm).filter(Boolean));
  const fromPlan = (t: TaskRow) => !!t.habit_id || plan.has(norm(t.text));
  const seen = new Set<string>();
  const out: string[] = [];
  const take = (t: TaskRow) => {
    const k = norm(t.text);
    if (out.length >= limit || !k || seen.has(k)) return;
    seen.add(k);
    out.push(t.text.trim());
  };
  done.filter(fromPlan).forEach(take);
  const byArea = (["work", "personal", "development", null] as const).map((a) => done.filter((t) => !fromPlan(t) && (t.area ?? null) === a));
  for (let i = 0; out.length < limit && byArea.some((l) => l.length > i); i++) byArea.forEach((l) => l[i] && take(l[i]!));
  return out;
}

/** The life area with the most finished items this week (sets which celebration plays). */
export function topArea(done: Pick<TaskRow, "area">[]): "personal" | "work" | "development" {
  const n = { personal: 0, work: 0, development: 0 };
  for (const t of done) if (t.area && t.area in n) n[t.area as keyof typeof n] += 1;
  // A tie (or nothing filed) goes to Personal development, then Personal life.
  return (["development", "personal", "work"] as const).reduce((best, a) => (n[a] > n[best] ? a : best), "development");
}

/**
 * "Plan next week" on the Week page: from Saturday (plan a day ahead) until the end of Monday.
 * The week it plans: the coming one on Sat/Sun, this one on Monday. Null on other days.
 */
export function planWeekTarget(now: Date): string | null {
  const day = now.getDay();
  const monday = mondayOf(now);
  if (day === 6 || day === 0) return toISO(addDays(monday, 7));
  if (day === 1) return toISO(monday);
  return null;
}

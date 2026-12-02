// The end-of-week review ("Week 11, completed"): when it shows, and what it says.
import type { TaskRow } from "./database.types";

/** Sunday from 8:00 (the device's own time), once per week, only for the week you're in. */
export function shouldShowWeekReview(now: Date, weekStartISO: string, currentWeekISO: string, seen: boolean): boolean {
  return !seen && weekStartISO === currentWeekISO && now.getDay() === 0 && now.getHours() >= 8;
}

export type WeekSummary = { done: number; total: number; open: number; perDay: number[]; doneTexts: string[] };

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
  return { done: done.length, total: items.length, open: items.length - done.length, perDay, doneTexts: done.map((t) => t.text.trim()) };
}

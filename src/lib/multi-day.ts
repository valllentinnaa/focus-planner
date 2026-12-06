import type { TaskRow } from "./database.types";

/**
 * A multi-day list item ("limfni ×3") as the life-area list shows it.
 * - open: its days not ticked yet and still to come (today or later). A missed day doesn't count:
 *   it stays unticked in its own day box, but no longer keeps the list item open.
 * - done: ticked, or nothing left to do (every day ticked or passed).
 */
export function multiDayState(task: Pick<TaskRow, "done">, kids: Pick<TaskRow, "done" | "task_date">[], todayISO: string) {
  const open = kids.filter((k) => !k.done && (k.task_date ?? "") >= todayISO).length;
  return { open, done: task.done || open === 0, total: kids.length };
}

// Food lists: the order items show in.
import type { FoodItemRow } from "./database.types";
import { fromISO, weekKey } from "./dates";

/**
 * Open items first, done after. On the cooking list, open items without a day come first (still
 * to plan), then the planned ones by day. Otherwise the list's own order stays.
 */
export function orderFoodList<T extends Pick<FoodItemRow, "done" | "cook_date">>(rows: T[]): T[] {
  const open = rows.filter((r) => !r.done);
  const undated = open.filter((r) => !r.cook_date);
  const dated = open.filter((r) => r.cook_date).sort((a, b) => (a.cook_date! < b.cook_date! ? -1 : a.cook_date! > b.cook_date! ? 1 : 0));
  return [...undated, ...dated, ...rows.filter((r) => r.done)];
}

/** A meal moved to another day: that day, and the week it falls in (so it's on that week's cooking list). */
export function mealMove(date: string) {
  return { cook_date: date, week_start: weekKey(fromISO(date)) };
}

import { parseSchedule } from "@/lib/shapes";
import { useDocument } from "./document";
import { shoppingChanges, shoppingSummary } from "@/lib/shopping";
import { useQueryClient } from "@tanstack/react-query";
import { rawDb } from "@/lib/supabase";
import { newId, useItems } from "./items";
import { mealMove } from "@/lib/food";
import type { FoodItemRow } from "@/lib/database.types";

export type FoodDoc = { notes: string; schedule: string[] };

export function useFoodWeek(weekStart: string) {
  return useDocument<"food_weeks", FoodDoc>({
    table: "food_weeks",
    keyColumn: "week_start",
    keyValue: weekStart,
    fromRow: (r) => ({ notes: r?.notes ?? "", schedule: parseSchedule(r?.schedule) }),
    toRow: (d) => ({ notes: d.notes, schedule: d.schedule }),
  });
}

/** live: someone else can edit it too (a shared shopping list), so check for changes. */
export function useFoodItems(weekStart: string, live = false) {
  return useItems({
    table: "food_items",
    filters: { week_start: weekStart },
    orderBy: ["position", "created_at"],
    refetchInterval: live ? 15_000 : false,
  });
}

/** Cooking items planned for a day (day boxes, Daily journal). Shares the Food tab's cache. */
export function useMeals(weekStart: string, enabled = true) {
  const { items, update } = useItems({
    table: "food_items",
    filters: { week_start: weekStart },
    orderBy: ["position", "created_at"],
    enabled,
  });
  const byDay: Record<string, FoodItemRow[]> = {};
  for (const it of items) if (it.list === "cooking" && it.cook_date) (byDay[it.cook_date] ??= []).push(it);
  return {
    byDay,
    setDone: (id: string, done: boolean) => update(id, { done }),
    setTime: (id: string, time: string | null) => update(id, { cook_time: time }),
    setText: (id: string, text: string) => update(id, { text }),
    /** Off this day (and its time); it stays on the cooking list. */
    unplan: (id: string) => update(id, { cook_date: null, cook_time: null }),
    /** To another day — in another week too (it then sits on that week's cooking list). */
    moveTo: (id: string, date: string) => update(id, mealMove(date)),
  };
}

/** The week's shopping list as a single line (Week → Personal life). Shares the Food tab's cache. */
export function useShopping(weekStart: string) {
  const { items, update } = useFoodItems(weekStart);
  const summary = shoppingSummary(items);
  return {
    ...summary,
    setAllDone: (done: boolean) => shoppingChanges(items, done).forEach((c) => update(c.id, { done: c.done })),
  };
}

/**
 * A planned meal back to Food ideas (the Move sheet's "Back to Food ideas"): it becomes a food idea
 * and leaves the cooking list. The idea is saved first, so nothing is lost if that fails.
 */
export function useMealToIdeas() {
  const qc = useQueryClient();
  return async (meal: FoodItemRow) => {
    const { error } = await rawDb.from("ideas").insert({ id: newId(), area: "food", text: meal.text, position: 0 });
    if (error) throw error;
    const del = await rawDb.from("food_items").delete().eq("id", meal.id);
    if (del.error) throw del.error;
    await Promise.all([qc.invalidateQueries({ queryKey: ["food_items"] }), qc.invalidateQueries({ queryKey: ["ideas"] })]);
  };
}

// The current 12W cycle's habits and their daily check-offs.
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { leftToPlace, periodOf, periodRange } from "@/lib/habits";
import { addDays } from "date-fns";
import { fromISO, toISO } from "@/lib/dates";
import { rawDb } from "@/lib/supabase";
import { useUserId } from "./auth";
import { useCurrentQuarter, useGoals } from "./quarter";
import { useItems } from "./items";
import { useSettings } from "./profile";
import { useWeek } from "./week";

/** This cycle's habits (written ones), in 12W order. */
export function useHabits() {
  const { quarter, loading: qLoading } = useCurrentQuarter();
  const { goals, loading, goalOps } = useGoals(quarter?.id ?? null);
  const habits = useMemo(() => goals.filter((g) => g.area === "habits" && g.text.trim()), [goals]);
  return { quarter, habits, loading: qLoading || (!!quarter && loading), goalOps };
}

/**
 * Check-offs between two days (inclusive), with a toggle. `byGoal` maps a habit to the set of
 * days it was ticked.
 */
export function useHabitChecks(from: string, to: string, enabled = true) {
  const list = useItems({ table: "habit_checks", filters: {}, range: { column: "day", from, to }, orderBy: ["day"], enabled });
  const byGoal = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const c of list.items) {
      if (!m.has(c.goal_id)) m.set(c.goal_id, new Set());
      m.get(c.goal_id)!.add(c.day);
    }
    return m;
  }, [list.items]);
  const toggle = (goalId: string, day: string) => {
    const hit = list.items.find((c) => c.goal_id === goalId && c.day === day);
    if (hit) list.remove(hit.id);
    else list.add({ goal_id: goalId, day });
  };
  return { byGoal, toggle, loading: list.loading };
}


/**
 * Times-based habits seen from a week: each with how many are left to place in its period
 * (week / month / 12 weeks). Counts the habit's tasks that have a day in that period.
 */
export function useHabitsToPlace(weekStart: string) {
  const userId = useUserId();
  const { quarter, habits } = useHabits();
  const timed = useMemo(() => habits.filter((h) => !!h.habit_per_week), [habits]);
  const cycleStart = quarter?.start_date ?? weekStart;
  const ranges = useMemo(() => new Map(timed.map((h) => [h.id, periodRange(periodOf(h), weekStart, cycleStart)])), [timed, weekStart, cycleStart]);
  const all = [...ranges.values()];
  const from = all.length ? all.map((r) => r.from).sort()[0]! : weekStart;
  const to = all.length ? all.map((r) => r.to).sort().at(-1)! : weekStart;
  const ids = timed.map((h) => h.id).sort();
  const q = useQuery({
    // Under "tasks", so it refreshes whenever tasks change (placing, moving, deleting).
    queryKey: ["tasks", userId, "habit-placements", ids.join(","), from, to],
    enabled: !!userId && ids.length > 0,
    queryFn: async () => {
      const { data, error } = await rawDb.from("tasks").select("id, habit_id, task_date, done").in("habit_id", ids).gte("task_date", from).lte("task_date", to);
      if (error) throw error;
      return (data ?? []) as { id: string; habit_id: string; task_date: string; done: boolean }[];
    },
  });
  const placed = q.data ?? [];
  // Habits not automatic: only the ones picked for this week (or already put on its days).
  const { settings } = useSettings();
  const { doc: week } = useWeek(weekStart);
  const picked = new Set(week.habitsPicked);
  return timed.flatMap((h) => {
    const r = ranges.get(h.id);
    const left = leftToPlace(h, placed, r);
    const mine = placed.filter((t) => t.habit_id === h.id && (!r || (t.task_date >= r.from && t.task_date <= r.to)));
    // All times placed and every one ticked: shown as "dance ×2", ticked.
    const done = left === 0 && mine.length > 0 && mine.every((t) => t.done);
    if (!settings.habitsAuto && !picked.has(h.id) && !mine.some((t) => t.task_date >= weekStart && t.task_date <= toISO(addDays(fromISO(weekStart), 6)))) return [];
    return [{ habit: h, period: periodOf(h), left, target: h.habit_per_week ?? 0, done }];
  });
}

/**
 * How many days each habit was done between two days (inclusive): days it was ticked off, plus
 * days a placed habit task was done (the same day counts once). For the 12W results.
 */
export function useHabitTimes(habitIds: string[], from: string, to: string) {
  const userId = useUserId();
  const checks = useHabitChecks(from, to, habitIds.length > 0);
  const key = [...habitIds].sort().join(",");
  const ids = useMemo(() => (key ? key.split(",") : []), [key]);
  const q = useQuery({
    queryKey: ["tasks", userId, "habit-times", key, from, to],
    enabled: !!userId && ids.length > 0,
    queryFn: async () => {
      const { data, error } = await rawDb.from("tasks").select("habit_id, task_date").in("habit_id", ids).eq("done", true).gte("task_date", from).lte("task_date", to);
      if (error) throw error;
      return (data ?? []) as { habit_id: string; task_date: string }[];
    },
  });
  const times = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of ids) {
      const days = new Set(checks.byGoal.get(id) ?? []);
      for (const t of q.data ?? []) if (t.habit_id === id && t.task_date) days.add(t.task_date);
      m.set(id, days.size);
    }
    return m;
  }, [ids, checks.byGoal, q.data]);
  return { times, loading: checks.loading || (ids.length > 0 && q.isPending) };
}

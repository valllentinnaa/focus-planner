// Unified tasks: one table behind Week life-areas, Week day boxes, Daily and Month.
// Query hooks return a slice (a week, a day, a month); the ops mutate the table and keep every
// cached slice consistent so a change in one view appears in the others without a manual refresh.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import * as Crypto from "expo-crypto";
import { rawDb } from "@/lib/supabase";
import type { TaskArea, TaskRow } from "@/lib/database.types";
import { addDays } from "date-fns";
import { fromISO, mondayOf, toISO } from "@/lib/dates";
import { placementColumns, postponeColumns, unscheduleColumns, type Placement } from "@/lib/tasks";
import { useUserId } from "./auth";

const TEXT_SAVE_MS = 600;

type Builder = any; // the untyped rawDb builder; typed callers guard the edges

function useTaskSlice(part: readonly unknown[], build: (b: Builder) => Builder, enabled = true) {
  const userId = useUserId();
  return useQuery({
    queryKey: ["tasks", userId, ...part] as const,
    enabled: !!userId && enabled,
    queryFn: async () => {
      const base = rawDb.from("tasks").select("*");
      const { data, error } = await build(base).order("position", { ascending: true }).order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as TaskRow[];
    },
  });
}

/** Every task owned by a given week (area items, loose items and day items for that week). */
export function useWeekTasks(weekStart: string) {
  const q = useTaskSlice(["week", weekStart], (b) => b.eq("week_start", weekStart));
  // pending: nothing loaded yet, including while the cache is still being restored at launch.
  return { tasks: (q.data ?? []) as TaskRow[], loading: q.isLoading, pending: q.isPending };
}

/** Tasks scheduled to a specific day (shared by the Week day box and the Daily screen). */
export function useDayTasks(date: string) {
  const q = useTaskSlice(["day", date], (b) => b.eq("task_date", date));
  return { tasks: (q.data ?? []) as TaskRow[], loading: q.isLoading };
}

/** Superset for a month: every task in the weeks that overlap it; the screen filters for display. */
export function useMonthTasks(firstMonday: string, lastMonday: string) {
  const q = useTaskSlice(["month", firstMonday, lastMonday], (b) => b.gte("week_start", firstMonday).lte("week_start", lastMonday));
  return { tasks: (q.data ?? []) as TaskRow[], loading: q.isLoading };
}

export function useTaskOps() {
  const qc = useQueryClient();
  const userId = useUserId();
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  // Id of a task just created from this screen, so its input can take focus once.
  const [focusId, setFocusId] = useState<string | null>(null);
  // Id of a task just written in a blank line with "⋯": it opens its options (days, time…) once.
  const [menuId, setMenuId] = useState<string | null>(null);
  // Lines written this visit: a full day box keeps showing them instead of folding them away.
  const [recent, setRecent] = useState<ReadonlySet<string>>(() => new Set());

  /** Every cached task row (all slices), deduped — to find a task's days or its list item. */
  const cachedRows = useCallback(() => {
    const seen = new Map<string, TaskRow>();
    for (const [, rows] of qc.getQueriesData<TaskRow[]>({ queryKey: ["tasks"] })) for (const r of rows ?? []) seen.set(r.id, r);
    return [...seen.values()];
  }, [qc]);
  const eachSlice = useCallback(
    (fn: (rows: TaskRow[]) => TaskRow[]) => qc.setQueriesData<TaskRow[]>({ queryKey: ["tasks"] }, (rows) => (rows ? fn(rows) : rows)),
    [qc],
  );
  // Text typed but not saved yet (saving waits a moment). A refetch landing in between would show
  // the old text, so these are put back on top of whatever the refetch brought.
  const unsaved = useRef<Map<string, string>>(new Map());
  const invalidate = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ["tasks"] });
    if (unsaved.current.size)
      qc.setQueriesData<TaskRow[]>({ queryKey: ["tasks"] }, (rows) =>
        rows?.map((r) => (unsaved.current.has(r.id) ? { ...r, text: unsaved.current.get(r.id)! } : r)),
      );
  }, [qc]);

  const add = useMutation({
    mutationFn: async (row: Partial<TaskRow> & { id: string; week_start: string }) => {
      const { error } = await rawDb.from("tasks").insert(row as never);
      if (error) throw error;
    },
    onSettled: invalidate,
  });

  // Rows being inserted: their typed text waits for the insert to land before it's saved (an
  // update that arrives first would find no row and be lost — the "k" instead of "kupane" bug).
  const pending = useRef<Map<string, Promise<unknown>>>(new Map());
  const afterInsert = (id: string, fn: () => void) => {
    const p = pending.current.get(id);
    if (p) p.then(fn, () => undefined);
    else fn();
  };

  const persist = useMutation({
    mutationFn: async ({ id, ...change }: Partial<TaskRow> & { id: string }) => {
      const { error } = await rawDb.from("tasks").update(change as never).eq("id", id);
      if (error) throw error;
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await rawDb.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });

  const ops = useMemo(
    () => ({
      /** Create a task at a placement (area column, a day, or loose within a week). */
      add(placement: Placement, weekStart: string, text = "", position = 0, opts: { done?: boolean; wasFocus?: boolean; focus?: boolean | "menu" } = {}) {
        const id = Crypto.randomUUID();
        const cols = placementColumns(placement, weekStart);
        const row = { id, text, done: !!opts.done, position, ...(opts.wasFocus ? { was_focus: true } : {}), ...cols };
        // Show it straight away (no waiting for the server), so a new line is there to type into.
        const now = new Date().toISOString();
        const shown = { task_time: null, parent_id: null, ...row, user_id: userId, created_at: now, updated_at: now } as TaskRow;
        for (const [key, rows] of qc.getQueriesData<TaskRow[]>({ queryKey: ["tasks"] })) {
          const [, , kind, a, b] = key as unknown[];
          const fits =
            (kind === "week" && a === shown.week_start) ||
            (kind === "day" && a === shown.task_date) ||
            (kind === "month" && typeof a === "string" && typeof b === "string" && shown.week_start >= a && shown.week_start <= b);
          if (fits && rows && !rows.some((r) => r.id === id)) qc.setQueryData<TaskRow[]>(key, [...rows, shown]);
        }
        const p = add.mutateAsync(row);
        pending.current.set(id, p);
        p.catch(() => undefined).finally(() => pending.current.delete(id));
        if (!opts.done) setRecent((r) => new Set(r).add(id));
        if (opts.focus === "menu") {
          setMenuId(id);
          setTimeout(() => setMenuId((m) => (m === id ? null : m)), 1500);
        } else if (!opts.done && opts.focus !== false) setFocusId(id); // a new empty line gets the cursor; a filed done one or one written in a blank row doesn't
        return id;
      },
      setText(id: string, text: string) {
        // A day of a multi-day task edits the list item; the list item's days follow (DB trigger too).
        const row = cachedRows().find((r) => r.id === id);
        const root = row?.parent_id ?? id;
        const kids = cachedRows().filter((r) => r.parent_id === root).map((r) => r.id);
        eachSlice((rows) => rows.map((r) => (r.id === root || r.parent_id === root ? { ...r, text } : r)));
        id = root;
        unsaved.current.set(id, text);
        kids.forEach((k) => unsaved.current.set(k, text));
        if (kids.length) setTimeout(() => kids.forEach((k) => afterInsert(k, () => persist.mutate({ id: k, text }, { onSettled: () => unsaved.current.get(k) === text && unsaved.current.delete(k) }))), TEXT_SAVE_MS + 50);
        const existing = timers.current.get(id);
        if (existing) clearTimeout(existing);
        timers.current.set(
          id,
          setTimeout(() => {
            timers.current.delete(id);
            afterInsert(id, () => persist.mutate({ id, text }, { onSettled: () => unsaved.current.get(id) === text && unsaved.current.delete(id) }));
          }, TEXT_SAVE_MS),
        );
      },
      /** Remember (or forget) the Google Calendar event made from a task. */
      setGcal(id: string, gcal_key: string | null) {
        eachSlice((rows) => rows.map((r) => (r.id === id ? { ...r, gcal_key } : r)));
        afterInsert(id, () => persist.mutate({ id, gcal_key }));
      },
      /** The note behind a task (kept on the list item; its days show it too). */
      setBody(id: string, body: string) {
        const row = cachedRows().find((r) => r.id === id);
        const root = row?.parent_id ?? id;
        const ids = [root, ...cachedRows().filter((r) => r.parent_id === root).map((r) => r.id)];
        eachSlice((rows) => rows.map((r) => (ids.includes(r.id) ? { ...r, body } : r)));
        return Promise.all(ids.map((i) => new Promise<void>((res, rej) => afterInsert(i, () => persist.mutate({ id: i, body }, { onSuccess: () => res(), onError: rej })))));
      },
      /** Set (or clear) a day task's time; optionally replace its text (time moved out of it). */
      setTime(id: string, time: string | null, text?: string) {
        const existing = timers.current.get(id);
        if (existing) clearTimeout(existing);
        timers.current.delete(id);
        // This change carries the text now: forget the older typed text, or the refresh after
        // saving would put it back (e.g. "16:30 Karfiol" over "Karfiol").
        if (text !== undefined) unsaved.current.delete(id);
        const change = { task_time: time, ...(text !== undefined ? { text } : {}) };
        eachSlice((rows) => rows.map((r) => (r.id === id ? { ...r, ...change } : r)));
        afterInsert(id, () => persist.mutate({ id, ...change }, { onSettled: invalidate }));
      },
      setDone(id: string, done: boolean): void {
        const all = cachedRows();
        const row = all.find((r) => r.id === id);
        const kids = all.filter((r) => r.parent_id === id);
        if (kids.length) {
          // The list item of a multi-day task: ticking it ticks the next open day (like a habit);
          // when every day is done, unticking reopens them all.
          const today = toISO(new Date());
          const open = kids.filter((k) => !k.done).sort((a, b) => (a.task_date ?? "").localeCompare(b.task_date ?? ""));
          if (done && open.length) {
            const next = open.find((k) => k.task_date === today) ?? open[0]!;
            return ops.setDone(next.id, true);
          }
          if (!done) kids.forEach((k) => k.done && ops.setDone(k.id, false));
          return;
        }
        eachSlice((rows) => {
          let next = rows.map((r) => (r.id === id ? { ...r, done } : r));
          // A day of a multi-day task: its list item is done once every day is (DB keeps this too).
          const pid = row?.parent_id;
          if (pid) {
            const sibs = cachedRows().map((r) => (r.id === id ? { ...r, done } : r)).filter((r) => r.parent_id === pid);
            const allDone = sibs.every((r) => r.done);
            next = next.map((r) => (r.id === pid ? { ...r, done: allDone } : r));
          }
          return next;
        });
        // A day of a multi-day task: then keep its list item in step (the database trigger does the
        // same) — saved after the day itself, in order.
        const pid = row?.parent_id;
        const parentDone = pid ? cachedRows().filter((r) => r.parent_id === pid).every((r) => (r.id === id ? done : r.done)) : false;
        persist.mutate(
          { id, done },
          { onSettled: () => (pid ? persist.mutate({ id: pid, done: parentDone }, { onSettled: invalidate }) : invalidate()) },
        );
      },
      /**
       * Put a list item on several days (multi-select in Move). 0 or 1 day: it's a plain task on
       * that day. 2+ days: it stays in its list as "×N" with one linked copy per day, each ticked on
       * its own (multi_day_tasks migration).
       */
      setDays(task: TaskRow, days: string[]): void {
        const want = [...new Set(days)].sort();
        const kids = cachedRows().filter((r) => r.parent_id === task.id);
        if (want.length <= 1 && !kids.length) {
          return want[0] ? ops.move(task, { kind: "day", date: want[0] }) : ops.unschedule(task);
        }
        // The whole change is saved as one sequence (parent, then its days) so nothing races.
        const steps: (() => PromiseLike<{ error: unknown }>)[] = [];
        if (want.length <= 1) {
          const keep = kids.find((k) => k.task_date === want[0]);
          const cols = { task_date: want[0] ?? null, task_time: keep?.task_time ?? null, done: keep?.done ?? false };
          eachSlice((rows) => rows.filter((r) => r.parent_id !== task.id).map((r) => (r.id === task.id ? { ...r, ...cols } : r)));
          steps.push(() => rawDb.from("tasks").delete().eq("parent_id", task.id));
          steps.push(() => rawDb.from("tasks").update(cols as never).eq("id", task.id));
        } else {
          const have = new Set(kids.map((k) => k.task_date ?? ""));
          // A plain day task becoming multi-day: its day (and tick, and time) becomes one of the copies.
          const wasDay = !kids.length ? task.task_date : null;
          const gone = kids.filter((k) => !want.includes(k.task_date ?? "")).map((k) => k.id);
          const fresh = want
            .filter((d) => !have.has(d))
            .map((d, i) => ({
              id: Crypto.randomUUID(),
              text: task.text,
              done: d === wasDay ? task.done : false,
              position: i,
              parent_id: task.id,
              area: null,
              task_date: d,
              task_time: d === wasDay ? (task.task_time ?? null) : null,
              week_start: task.week_start,
            }));
          eachSlice((rows) => [
            ...rows
              .filter((r) => !gone.includes(r.id))
              .map((r) => (r.id === task.id && !kids.length ? { ...r, task_date: null, task_time: null, done: false } : r)),
            ...(rows.some((r) => r.id === task.id) ? fresh.map((f) => ({ ...f, user_id: task.user_id, created_at: "", updated_at: "" }) as TaskRow) : []),
          ]);
          if (!kids.length) steps.push(() => rawDb.from("tasks").update({ task_date: null, task_time: null, done: false } as never).eq("id", task.id));
          // Dropping a day can leave only ticked days: then the item is done (no "×0").
          const allDone = [...kids.filter((k) => !gone.includes(k.id)), ...fresh].every((k) => k.done);
          if (kids.length && allDone !== task.done) {
            eachSlice((rows) => rows.map((r) => (r.id === task.id ? { ...r, done: allDone } : r)));
            steps.push(() => rawDb.from("tasks").update({ done: allDone } as never).eq("id", task.id));
          }
          if (gone.length) steps.push(() => rawDb.from("tasks").delete().in("id", gone));
          if (fresh.length) steps.push(() => rawDb.from("tasks").insert(fresh as never));
        }
        void (async () => {
          for (const step of steps) {
            const { error } = await step();
            if (error) break;
          }
          void invalidate();
        })();
      },
      /** A finished day focus that was one of the day's tasks: shown crossed out in the focus box too. */
      markWasFocus(id: string) {
        eachSlice((rows) => rows.map((r) => (r.id === id ? { ...r, was_focus: true } : r)));
        persist.mutate({ id, was_focus: true }, { onSettled: invalidate });
      },
      remove(id: string) {
        eachSlice((rows) => rows.filter((r) => r.id !== id && r.parent_id !== id));
        del.mutate(id);
      },
      /**
       * Put a "times a week" habit on a day: a task in Personal Development on that day, linked to
       * the habit (ticking it counts for the habit — see the habit_tasks migration).
       */
      /** Put a habit on a day (done = already did it that day). */
      planHabit(habit: { id: string; text: string; habit_area?: TaskArea | null }, date: string, done = false) {
        const id = Crypto.randomUUID();
        // Lands in the habit's life area (Personal development unless it has its own).
        const cols = placementColumns({ kind: "day", date }, date, { area: habit.habit_area ?? "development", task_date: null });
        add.mutate({ id, text: habit.text.trim(), done, position: 0, habit_id: habit.id, ...cols });
        return id;
      },
      /** Move a task to a new placement (drag, assign-to-day, send-to-area). */
      move(task: TaskRow, placement: Placement) {
        // A habit row dragged from the Week list is placed on the day it's dropped on.
        const habitId = plannedHabitId(task);
        if (habitId) {
          if (placement.kind === "day") ops.planHabit({ id: habitId, text: task.text }, placement.date);
          return;
        }
        const cols = placementColumns(placement, task.week_start, task);
        eachSlice((rows) => rows.map((r) => (r.id === task.id ? { ...r, ...cols } : r)));
        persist.mutate({ id: task.id, ...cols }, { onSettled: invalidate });
      },
      /** Take it off its day; it stays in its life area. */
      unschedule(task: TaskRow) {
        const cols = unscheduleColumns();
        eachSlice((rows) => rows.map((r) => (r.id === task.id ? { ...r, ...cols } : r)));
        persist.mutate({ id: task.id, ...cols }, { onSettled: invalidate });
      },
      /** Push to next week (or back, weeks = -1): a dated task ±7 days; an area/loose task to that week. */
      postpone(task: TaskRow, weeks = 1) {
        // A multi-day list item moves to next week without its days (pick them again there).
        cachedRows().filter((r) => r.parent_id === task.id).forEach((k) => ops.remove(k.id));
        const cols = postponeColumns(task, weeks);
        eachSlice((rows) => rows.map((r) => (r.id === task.id ? { ...r, ...cols } : r)));
        persist.mutate({ id: task.id, ...cols }, { onSettled: invalidate });
      },
      /** Move to today (quick action from a day/area). */
      scheduleToday(task: TaskRow) {
        const date = toISO(new Date());
        this.move(task, { kind: "day", date });
      },
      nextDay: (date: string) => toISO(addDays(fromISO(date), 1)),
      mondayOfISO: (date: string) => toISO(mondayOf(fromISO(date))),
    }),
    [add, persist, del, eachSlice, invalidate, cachedRows, qc, userId],
  );

  return useMemo(() => ({ ...ops, focusId, menuId, recent }), [ops, focusId, menuId, recent]);
}

export type TaskOps = ReturnType<typeof useTaskOps>;

/** A "times a week" habit, dragged like a task from the Week list (not a real task yet). */
const PLAN_PREFIX = "plan:";
export const plannedHabitDrag = (habit: { id: string; text: string }, weekStart: string): TaskRow =>
  ({ id: PLAN_PREFIX + habit.id, text: habit.text, done: false, week_start: weekStart, area: "development", task_date: null, position: 0, user_id: "", created_at: "", updated_at: "" }) as TaskRow;
const plannedHabitId = (t: TaskRow) => (t.id.startsWith(PLAN_PREFIX) ? t.id.slice(PLAN_PREFIX.length) : null);

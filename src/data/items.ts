// Lists of rows (food items, goals, steps, people, gift ideas) with optimistic add / update / remove.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import * as Crypto from "expo-crypto";
import { rawDb } from "@/lib/supabase";
import type { Database } from "@/lib/database.types";
import { useUserId } from "./auth";

type Tables = Database["public"]["Tables"];
type ListTable = "food_items" | "goals" | "goal_steps" | "habit_checks" | "routines" | "routine_checks" | "people" | "gift_ideas" | "wishlist_items" | "clipboard_items" | "vision_items" | "ideas" | "goal_dump" | "clipboard_attachments" | "away_periods" | "vision_boards" | "vision_board_links" | "trips" | "trip_items" | "packing_defaults" | "trip_people";
type Row<T extends ListTable> = Tables[T]["Row"];
type Insert<T extends ListTable> = Tables[T]["Insert"];

export const newId = () => Crypto.randomUUID();

export function useItems<T extends ListTable>(opts: {
  table: T;
  /** Equality filters, e.g. { week_start: "2026-10-26" }. A range is passed via `range`. */
  filters: Partial<Record<keyof Row<T> & string, string>>;
  range?: { column: keyof Row<T> & string; from: string; to: string };
  /** Only rows whose column is one of these values (e.g. the steps of the goals on screen). */
  oneOf?: { column: keyof Row<T> & string; values: string[] };
  orderBy?: (keyof Row<T> & string)[];
  enabled?: boolean;
  /** Check again every N ms (a list someone else can edit too). */
  refetchInterval?: number | false;
}) {
  const userId = useUserId();
  const qc = useQueryClient();
  const filterKey = JSON.stringify([opts.filters, opts.range ?? null, opts.oneOf ? [opts.oneOf.column, [...opts.oneOf.values].sort()] : null]);
  const queryKey = useMemo(() => [opts.table, userId, filterKey] as const, [opts.table, userId, filterKey]);

  const query = useQuery({
    queryKey,
    enabled: !!userId && opts.enabled !== false,
    refetchInterval: opts.refetchInterval ?? false,
    // A "one of these ids" list (e.g. the actions of the goals on screen) gets a new key whenever a
    // goal is added; keep showing what's there meanwhile instead of an empty list for a moment
    // (which made every project flash open with "+ action" and the page jump).
    placeholderData: opts.oneOf ? (prev: Row<T>[] | undefined) => prev?.filter((r) => opts.oneOf!.values.includes(String((r as Record<string, unknown>)[opts.oneOf!.column]))) : undefined,
    queryFn: async () => {
      // Always only my own rows: some lists can be shared with me (a friend's shopping list), and
      // those must never mix into mine. RLS alone would return everything I'm allowed to see.
      let q = rawDb.from(opts.table).select("*").eq("user_id", userId!);
      for (const [col, val] of Object.entries(opts.filters)) if (val !== undefined) q = q.eq(col, val as string);
      if (opts.range) q = q.gte(opts.range.column, opts.range.from).lte(opts.range.column, opts.range.to);
      if (opts.oneOf) {
        if (!opts.oneOf.values.length) return [] as Row<T>[];
        q = q.in(opts.oneOf.column, opts.oneOf.values as never[]);
      }
      for (const col of opts.orderBy ?? ["created_at"]) q = q.order(col, { ascending: true });
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Row<T>[];
    },
  });

  const leavesList = (change: Record<string, unknown>) =>
    Object.entries(opts.filters).some(([col, val]) => val !== undefined && col in change && change[col] !== val);
  const setLocal = (fn: (cur: Row<T>[]) => Row<T>[]) => qc.setQueryData<Row<T>[]>(queryKey, (cur) => fn(cur ?? []));
  const invalidate = () => qc.invalidateQueries({ queryKey });

  const add = useMutation({
    mutationFn: async (row: Insert<T> & { id: string }) => {
      const { error } = await rawDb.from(opts.table).insert(row);
      if (error) throw error;
    },
    onMutate: async (row) => {
      await qc.cancelQueries({ queryKey });
      const now = new Date().toISOString();
      setLocal((cur) => [...cur, { user_id: userId, created_at: now, updated_at: now, done: false, position: 0, ...row } as Row<T>]);
    },
    onError: invalidate,
    onSettled: invalidate,
  });

  const addMany = useMutation({
    mutationFn: async (rows: (Insert<T> & { id: string })[]) => {
      const { error } = await rawDb.from(opts.table).insert(rows as Insert<T>[]);
      if (error) throw error;
    },
    onMutate: async (rows) => {
      await qc.cancelQueries({ queryKey });
      const now = new Date().toISOString();
      setLocal((cur) => [...cur, ...rows.map((row) => ({ user_id: userId, created_at: now, updated_at: now, done: false, position: 0, ...row }) as Row<T>)]);
    },
    onError: invalidate,
    onSettled: invalidate,
  });

  const update = useMutation({
    mutationFn: async ({ id, ...change }: Partial<Row<T>> & { id: string }) => {
      const { error } = await rawDb.from(opts.table).update(change as Record<string, unknown>).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, ...change }) => {
      await qc.cancelQueries({ queryKey });
      // Moved out of this list (e.g. a meal to another week): drop it here at once.
      setLocal((cur) => cur.map((r) => (r.id === id ? { ...r, ...change } : r)).filter((r) => r.id !== id || !leavesList(change)));
    },
    onError: invalidate,
    // The list it moved into may be cached too (e.g. next week was opened before).
    onSettled: (_d, _e, { id: _id, ...change }) => {
      if (leavesList(change)) qc.invalidateQueries({ queryKey: [opts.table, userId] });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await rawDb.from(opts.table).delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey });
      setLocal((cur) => cur.filter((r) => r.id !== id));
    },
    onError: invalidate,
  });

  return {
    items: query.data ?? [],
    loading: query.isLoading,
    error: query.error,
    /** The last save that the database refused (so the screen can say so instead of silently undoing). */
    saveError: (update.error ?? add.error ?? remove.error) as { message?: string } | null,
    add: (row: Omit<Insert<T>, "id" | "user_id">) => {
      const id = newId();
      add.mutate({ ...(row as Insert<T>), id });
      return id;
    },
    /** Add and wait until it's saved (when another row needs this one to exist first). */
    addAsync: async (row: Omit<Insert<T>, "id" | "user_id">) => {
      const id = newId();
      await add.mutateAsync({ ...(row as Insert<T>), id });
      return id;
    },
    /** Several rows in one insert. */
    addMany: (rows: Omit<Insert<T>, "id" | "user_id">[]) => {
      if (!rows.length) return [];
      const withIds = rows.map((r) => ({ ...(r as Insert<T>), id: newId() }));
      addMany.mutate(withIds);
      return withIds.map((r) => r.id);
    },
    update: (id: string, change: Partial<Row<T>>) => update.mutate({ id, ...change }),
    remove: (id: string) => remove.mutate(id),
    refetch: query.refetch,
  };
}

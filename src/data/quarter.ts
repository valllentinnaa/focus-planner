// The current 12-week cycle: the latest quarter row for the user, its goals and their steps.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { rawDb } from "@/lib/supabase";
import type { GoalRow, QuarterRow } from "@/lib/database.types";
import { toISO, mondayOf } from "@/lib/dates";
import type { GoalWithSteps } from "@/lib/quarter-goals";
import { useUserId } from "./auth";
import { useItems } from "./items";

export function useCurrentQuarter() {
  const userId = useUserId();
  const qc = useQueryClient();
  const queryKey = useMemo(() => ["quarters", userId, "current"] as const, [userId]);
  const nextKey = useMemo(() => ["quarters", userId, "next"] as const, [userId]);

  // The current cycle: the latest one that isn't only planned ahead.
  const query = useQuery({
    queryKey,
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("quarters")
        .select("*")
        .eq("planned", false)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as QuarterRow | null;
    },
  });

  // The next 12W, if it has been opened for planning.
  const nextQuery = useQuery({
    queryKey: nextKey,
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("quarters")
        .select("*")
        .eq("planned", true)
        .order("start_date", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as QuarterRow | null;
    },
  });

  /** Open the next 12W for planning (or get it, if it's already open). Server: one transaction. */
  const openNext = useMutation({
    mutationFn: async () => {
      const { data, error } = await rawDb.rpc("open_next_quarter", {});
      if (error) throw error;
      return data as QuarterRow;
    },
    onSuccess: (row) => qc.setQueryData(nextKey, row),
  });

  /** Change the planned cycle's start date. */
  const saveNext = useMutation({
    mutationFn: async ({ id, start_date }: { id: string; start_date: string }) => {
      const { data, error } = await rawDb.from("quarters").update({ start_date }).eq("id", id).select("*").single();
      if (error) throw error;
      return data as QuarterRow;
    },
    onSuccess: (row) => qc.setQueryData(nextKey, row),
  });

  const upsert = useMutation({
    mutationFn: async (change: { start_date?: string; notes?: string; theme_done?: boolean }) => {
      const current = query.data;
      if (current) {
        const { data, error } = await rawDb.from("quarters").update(change).eq("id", current.id).select("*").single();
        if (error) throw error;
        return data as QuarterRow;
      }
      const { data, error } = await rawDb
        .from("quarters")
        .insert({ start_date: change.start_date ?? toISO(mondayOf(new Date())), notes: change.notes ?? "" })
        .select("*")
        .single();
      if (error) throw error;
      return data as QuarterRow;
    },
    onSuccess: (row) => {
      qc.setQueryData(queryKey, row);
      // The 12W page's focus card reads the same row on its own.
      qc.invalidateQueries({ queryKey: ["quarters", userId, row.id] });
    },
  });

  // Completing: the planned next cycle (if opened) becomes current; otherwise a new row.
  // One server-side transaction: new cycle + habits marked → + the unfinished goals picked.
  const startNext = useMutation({
    mutationFn: async ({ start_date, carry, vision }: { start_date: string; carry: string[]; vision: string[] }) => {
      const { data, error } = await rawDb.rpc("start_next_quarter", { p_start: start_date, p_carry: carry, p_vision: vision });
      if (error) throw error;
      return data as QuarterRow;
    },
    onSuccess: (row) => {
      qc.setQueryData(queryKey, row);
      qc.setQueryData(nextKey, null); // a planned cycle (if any) is now the current one
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["goal_steps"] });
      qc.invalidateQueries({ queryKey: ["vision_items"] });
    },
  });

  return {
    quarter: query.data ?? null,
    next: nextQuery.data ?? null,
    openNext: () => openNext.mutateAsync(),
    opening: openNext.isPending,
    saveNext: (id: string, start_date: string) => saveNext.mutate({ id, start_date }),
    loading: query.isPending,
    error: query.error,
    save: upsert.mutate,
    /** `vision`: the vision board items to take into the next cycle. */
    startNext: (start_date: string, carry: string[], vision: string[] = []) => startNext.mutateAsync({ start_date, carry, vision }),
    starting: startNext.isPending,
  };
}

export function useGoals(quarterId: string | null) {
  const goals = useItems({ table: "goals", filters: { quarter_id: quarterId ?? "" }, orderBy: ["position", "created_at"], enabled: !!quarterId });
  // Only this cycle's actions (not every action from every 12W ever).
  const goalIds = useMemo(() => goals.items.map((g) => g.id), [goals.items]);
  const steps = useItems({
    table: "goal_steps",
    filters: {},
    oneOf: { column: "goal_id", values: goalIds },
    orderBy: ["position", "created_at"],
    enabled: !!quarterId && !goals.loading,
  });
  const withSteps = useMemo<GoalWithSteps[]>(
    () => goals.items.map((g) => ({ ...g, steps: steps.items.filter((s) => s.goal_id === g.id) })),
    [goals.items, steps.items],
  );
  return { goals: withSteps, loading: goals.loading || steps.loading, goalOps: goals, stepOps: steps };
}

type OpenGoal = GoalWithSteps & { archived?: boolean | null };

/**
 * Every unfinished goal across all cycles (the 12W page filters out the current one), plus
 * bringing one into the current cycle (with its open actions) or letting it go.
 */
export function useOpenGoals(enabled: boolean) {
  const userId = useUserId();
  const qc = useQueryClient();
  const queryKey = useMemo(() => ["goals", userId, "open-all"] as const, [userId]);
  const goals = useQuery({
    queryKey,
    enabled: !!userId && enabled,
    queryFn: async () => {
      // Matches the partial index goals_leftovers (not done, not archived).
      const { data, error } = await rawDb.from("goals").select("*").eq("done", false).eq("archived", false);
      if (error) throw error;
      return (data ?? []) as (GoalRow & { archived?: boolean | null })[];
    },
  });
  const openIds = useMemo(() => (goals.data ?? []).map((g) => g.id), [goals.data]);
  const steps = useItems({
    table: "goal_steps",
    filters: {},
    oneOf: { column: "goal_id", values: openIds },
    orderBy: ["position", "created_at"],
    enabled: enabled && !!goals.data,
  });
  const withSteps = useMemo<OpenGoal[]>(
    () => (goals.data ?? []).map((g) => ({ ...g, steps: steps.items.filter((s) => s.goal_id === g.id) })),
    [goals.data, steps.items],
  );

  const call = async (fn: "bring_in_goal" | "let_go_goal", goalId: string) => {
    const { error } = await rawDb.rpc(fn, { p_goal: goalId });
    await qc.invalidateQueries({ queryKey: ["goals"] });
    await qc.invalidateQueries({ queryKey: ["goal_steps"] });
    if (error) throw error;
  };

  /** Let go: every earlier copy stops being offered, and stays as it was in its own cycle. */
  const letGo = (g: OpenGoal) => call("let_go_goal", g.id);

  /** Bring in: a fresh copy in the current cycle (same area; a project keeps its open actions). */
  const bringIn = (g: OpenGoal) => call("bring_in_goal", g.id);

  return { goals: withSteps, loading: goals.isPending, letGo, bringIn };
}

/** All your 12Ws, oldest first (for labelling which 12Ws a vision board is on). */
export function useQuarterList() {
  const userId = useUserId();
  const q = useQuery({
    queryKey: ["quarters", userId, "all"],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await rawDb.from("quarters").select("*").order("start_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuarterRow[];
    },
  });
  return q.data ?? [];
}
